// Cloudflare Worker for Moosify chat with multi‑provider failover
// Exported module for Workers runtime (ESM)

import { MOOSY_SYSTEM_PROMPT, transcriptFromHistory } from "./moosy-prompt.js";
import { handleAccountRoute, upsertUser, findSession, endSessions } from "./accounts.js";
import { networkKey, chatAllowed } from "./limits.js";
import { isOwner, isBanned, aiIsOff, luckyRoll, announcement, handleAdminRoute, moodPrompt, isStorming } from "./admin.js";

const PRODUCTION_ORIGIN = "https://moosify.pizzamonster.org";

// Login needs two Worker secrets:
//   GOOGLE_CLIENT_ID – OAuth Client ID from Google Cloud Console
//   SESSION_SECRET   – random string used to sign Moosify session tokens
// Without them, /api/login answers 503 and nobody is treated as logged in.
// Saved chats, carts and orders live in the D1 database bound as DB (see accounts.js).
// Without that binding, login still works but nothing is saved to the account.
// A session lasts 30 days from sign-in. Each visit (auth-status) that finds it older than
// a day gets a fresh token, so people who keep visiting stay signed in, and an idle
// session still expires. A token that never expired would stay valid forever if stolen.
const SESSION_TTL_SECONDS = 30 * 24 * 60 * 60;
const SESSION_RENEW_AFTER_SECONDS = 24 * 60 * 60;
// However often it is renewed, a login ends this long after signing in with Google.
const SESSION_MAX_SECONDS = 90 * 24 * 60 * 60;

const MAX_MESSAGE_LENGTH = 2000;
const MAX_HISTORY_ENTRIES = 50;
// The client history is not trusted: only the most recent turns reach the model, as labelled text.
const MAX_FORWARDED_HISTORY = 10;
const MAX_FORWARDED_ENTRY_LENGTH = 500;
const MAX_REPLY_TOKENS = 256;
const MAX_REQUEST_BODY_BYTES = 20_000;
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 30;

// In-memory rate limit store: IP -> { count, windowStart }
const rateLimitStore = new Map();
let lastSweep = 0;

// Google OAuth2 public keys cache: { keys, expiresAt, fetchedAt }
const googleCertsCache = { keys: null, expiresAt: 0, fetchedAt: 0 };
// Minimum gap between forced refetches when a token names an unknown key.
const GOOGLE_CERTS_REFETCH_MS = 10_000;

function getClientIp(request) {
  // Cloudflare sets cf-connecting-ip to the actual connecting client IP.
  // X-Forwarded-For is client-supplied and forgeable, so never trust it here.
  const cfIp = request.headers.get("cf-connecting-ip");
  if (cfIp) return cfIp.trim();
  const realIp = request.headers.get("x-real-ip");
  if (realIp) return realIp;
  return "unknown";
}

function isRateLimited(ip) {
  const now = Date.now();
  // Forget old visitors, at most once a window so a flood cannot make this slow
  if (rateLimitStore.size > 5000 && now - lastSweep > RATE_LIMIT_WINDOW_MS) {
    lastSweep = now;
    for (const [key, old] of rateLimitStore) if (now - old.windowStart > RATE_LIMIT_WINDOW_MS) rateLimitStore.delete(key);
  }
  const entry = rateLimitStore.get(ip);
  if (!entry) {
    rateLimitStore.set(ip, { count: 1, windowStart: now });
    return false;
  }
  if (now - entry.windowStart > RATE_LIMIT_WINDOW_MS) {
    rateLimitStore.set(ip, { count: 1, windowStart: now });
    return false;
  }
  if (entry.count >= RATE_LIMIT_MAX_REQUESTS) {
    return true;
  }
  entry.count++;
  return false;
}

export function validateHistory(history) {
  if (!Array.isArray(history)) return false;
  if (history.length > MAX_HISTORY_ENTRIES) return false;
  for (const entry of history) {
    if (!entry || typeof entry !== "object") return false;
    if (typeof entry.role !== "string" || !["user", "assistant"].includes(entry.role)) return false;
    if (typeof entry.content !== "string" || entry.content.length > MAX_MESSAGE_LENGTH) return false;
    if (entry.content.length === 0) return false;
  }
  return true;
}

async function readValidatedBody(request) {
  const contentLength = Number(request.headers.get("content-length") || 0);
  if (contentLength > MAX_REQUEST_BODY_BYTES) {
    throw new Error("Request too large");
  }
  if (!request.body) return {};
  const chunks = [];
  const reader = request.body.getReader();
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    total += value.byteLength;
    if (total > MAX_REQUEST_BODY_BYTES) throw new Error("Request too large");
  }
  const body = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  const text = new TextDecoder().decode(body);
  try {
    return JSON.parse(text || "{}");
  } catch {
    throw new Error("Invalid JSON");
  }
}

export function validateChatPayload(payload) {
  if (!payload || typeof payload !== "object") {
    throw new Error("Invalid payload");
  }
  if (payload.message === undefined) {
    throw new Error("Message is required");
  }
  if (typeof payload.message !== "string") {
    throw new Error("Message must be a string");
  }
  if (payload.message.trim() === "") {
    throw new Error("Message is required");
  }
  if (payload.message.length > MAX_MESSAGE_LENGTH) {
    throw new Error("Message must be a string under 2000 characters");
  }
  if (payload.history !== undefined && !validateHistory(payload.history)) {
    throw new Error("History must be an array of {role, content} entries (max 50)");
  }
}

function base64UrlDecode(input) {
  let base64 = input.replace(/-/g, "+").replace(/_/g, "/");
  while (base64.length % 4) base64 += "=";
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

function base64UrlEncode(bytes) {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function fetchGoogleCerts({ force = false } = {}) {
  const now = Date.now();
  if (!force && googleCertsCache.keys && now < googleCertsCache.expiresAt) {
    return googleCertsCache.keys;
  }
  try {
    const resp = await fetch("https://www.googleapis.com/oauth2/v3/certs");
    if (!resp.ok) throw new Error(`Google certs fetch failed: ${resp.status}`);
    const jwks = await resp.json();
    const keys = (jwks.keys || []).map((k) => ({
      kid: k.kid,
      kty: k.kty,
      alg: k.alg,
      use: k.use,
      n: k.n,
      e: k.e
    }));
    // Honor Google's Cache-Control max-age (default 1h)
    const maxAge = /max-age=(\d+)/.exec(resp.headers.get("cache-control") || "");
    googleCertsCache.keys = keys;
    googleCertsCache.fetchedAt = now;
    googleCertsCache.expiresAt = now + (maxAge ? Number(maxAge[1]) * 1000 : 60 * 60 * 1000);
    return keys;
  } catch (e) {
    return googleCertsCache.keys || [];
  }
}

async function importRsaJwk(key) {
  return await crypto.subtle.importKey(
    "jwk",
    {
      kty: key.kty || "RSA",
      alg: key.alg || "RS256",
      use: key.use || "sig",
      n: key.n,
      e: key.e
    },
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    true,
    ["verify"]
  );
}

async function validateGoogleIdToken(token, clientId) {
  const parts = token.split(".");
  if (parts.length !== 3) return null;

  let header, payload;
  try {
    header = JSON.parse(
      new TextDecoder().decode(base64UrlDecode(parts[0]))
    );
    payload = JSON.parse(
      new TextDecoder().decode(base64UrlDecode(parts[1]))
    );
  } catch {
    return null;
  }

  // Check expiry
  if (typeof payload.exp !== "number" || Date.now() >= payload.exp * 1000) return null;

  // Check issuer
  const expectedIssuer = "https://accounts.google.com";
  if (payload.iss !== expectedIssuer && payload.iss !== "accounts.google.com") return null;

  // Check audience (must be your Google Client ID)
  if (!clientId || payload.aud !== clientId) return null;

  // The owner page and bans go by email, so Google must vouch that it is really theirs
  if (payload.email_verified !== true) return null;

  // Verify signature using Google's public keys
  let keys = await fetchGoogleCerts();
  let key = keys.find((k) => k.kid === header.kid);
  if (!key && Date.now() - googleCertsCache.fetchedAt >= GOOGLE_CERTS_REFETCH_MS) {
    // Google may have rotated its keys since we cached them
    keys = await fetchGoogleCerts({ force: true });
    key = keys.find((k) => k.kid === header.kid);
  }
  if (!key || !key.n || !key.e) return null;

  try {
    const cryptoKey = await importRsaJwk(key);
    const signature = base64UrlDecode(parts[2]);
    const data = new TextEncoder().encode(`${parts[0]}.${parts[1]}`);
    const valid = await crypto.subtle.verify(
      "RSASSA-PKCS1-v1_5",
      cryptoKey,
      signature,
      data
    );
    if (!valid) return null;
  } catch {
    return null;
  }

  return {
    email: payload.email || null,
    name: payload.name || null,
    picture: payload.picture || null,
    sub: payload.sub || null,
    exp: payload.exp || null
  };
}

async function importHmacKey(secret) {
  return await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

async function makeSessionToken(user, secret) {
  // Moosify session token: an HS256 JWT signed with SESSION_SECRET.
  const now = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(
    new TextEncoder().encode(JSON.stringify({ alg: "HS256", typ: "JWT" }))
  );
  const payload = base64UrlEncode(
    new TextEncoder().encode(
      JSON.stringify({
        email: user.email,
        name: user.name,
        sub: user.sub,
        sk: user.sk || "",
        auth_time: user.authTime || now,
        iat: now,
        exp: Math.min(now + SESSION_TTL_SECONDS, (user.authTime || now) + SESSION_MAX_SECONDS)
      })
    )
  );
  const key = await importHmacKey(secret);
  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(`${header}.${payload}`)
  );
  return `${header}.${payload}.${base64UrlEncode(new Uint8Array(signature))}`;
}

// The token may be fine, but whether it was logged out cannot be checked right now.
class SessionUnavailable extends Error {}

async function getAuthenticatedUser(request, env, { allowBanned = false } = {}) {
  // Moosify session token in Authorization: Bearer header
  const secret = env?.SESSION_SECRET;
  if (!secret) return null;
  const auth = request.headers.get("authorization");
  if (!auth || !auth.startsWith("Bearer ")) return null;
  const token = auth.slice(7);
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const header = JSON.parse(new TextDecoder().decode(base64UrlDecode(parts[0])));
    if (header.alg !== "HS256") return null;
    const key = await importHmacKey(secret);
    const valid = await crypto.subtle.verify(
      "HMAC",
      key,
      base64UrlDecode(parts[2]),
      new TextEncoder().encode(`${parts[0]}.${parts[1]}`)
    );
    if (!valid) return null;
    const payload = JSON.parse(new TextDecoder().decode(base64UrlDecode(parts[1])));
    if (typeof payload.exp !== "number" || Date.now() >= payload.exp * 1000) return null;
    const authTime = payload.auth_time || payload.iat;
    if (authTime && Date.now() / 1000 >= authTime + SESSION_MAX_SECONDS) return null;
    if (env.DB && payload.sub) {
      try {
        // Logged out, or account deleted: the token is no longer good
        const account = await findSession(env, payload.sub);
        if (!account || account.session_key !== (payload.sk || "")) return null;
        if (!allowBanned && (await isBanned(env, payload.email))) return null;
      } catch (e) {
        console.error("Could not check session", e);
        throw new SessionUnavailable(); // never accept a login that might have been logged out
      }
    }
    return { email: payload.email, name: payload.name, sub: payload.sub, iat: payload.iat, sk: payload.sk, authTime };
  } catch (e) {
    if (e instanceof SessionUnavailable) throw e;
    return null;
  }
}

async function requireAuth(request, env, corsHeaders) {
  const user = await getAuthenticatedUser(request, env);
  if (!user) {
    return new Response(
      JSON.stringify({ error: "Authentication required. Please log in." }),
      {
        status: 401,
        headers: {
          "Content-Type": "application/json",
          "Access-Control-Allow-Credentials": "true",
          ...corsHeaders
        }
      }
    );
  }
  return null;
}

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": PRODUCTION_ORIGIN,
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "Access-Control-Allow-Credentials": "true",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff"
};

export default {
  async fetch(request, env, ctx) {
    try {
      return await handleRequest(request, env, ctx);
    } catch (e) {
      if (!(e instanceof SessionUnavailable)) throw e;
      return new Response(JSON.stringify({ error: "Could not check your login. Try again." }), {
        status: 503,
        headers: { "Content-Type": "application/json", ...CORS_HEADERS }
      });
    }
  }
};

async function handleRequest(request, env, ctx) {
  const corsHeaders = CORS_HEADERS;

  // Handle CORS preflight (not counted against the rate limit)
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  const ip = networkKey(getClientIp(request));
  if (isRateLimited(ip)) {
    return new Response(
      JSON.stringify({ error: "Too many requests. Please slow down." }),
      {
        status: 429,
        headers: { "Content-Type": "application/json", ...corsHeaders }
      }
    );
  }

  const url = new URL(request.url);
  const pathname = url.pathname;

  // ---------------------------------------------------------------------
  // 1️⃣ Health‑check endpoint – useful for CI/CD and monitoring
  // ---------------------------------------------------------------------
  if (request.method === "GET" && pathname === "/api/health") {
    return new Response(JSON.stringify({ status: "ok", timestamp: Date.now() }), {
      status: 200,
      headers: { "Content-Type": "application/json", ...corsHeaders }
    });
  }

  // ---------------------------------------------------------------------
  // 1.5️⃣ Auth status endpoint – public; returns logged-in user email if
  // Moosify session exists, otherwise not-authenticated.
  // ---------------------------------------------------------------------
  if (request.method === "GET" && pathname === "/api/auth-status") {
    const user = await getAuthenticatedUser(request, env);
    // Renew a session that is more than a day old, so regular visitors stay signed in
    let renewed = null;
    if (user && typeof user.iat === "number" && Date.now() / 1000 - user.iat > SESSION_RENEW_AFTER_SECONDS) {
      renewed = await makeSessionToken(user, env.SESSION_SECRET);
    }
    return new Response(
      JSON.stringify({
        authenticated: !!user,
        user: user ? { email: user.email, name: user.name } : null,
        ...(isOwner(env, user) ? { owner: true } : {}),
        persistence: !!env.DB,
        announcement: await announcement(env),
        storm: await isStorming(env),
        ...(renewed ? { token: renewed, expiresIn: SESSION_TTL_SECONDS } : {})
      }),
      { status: 200, headers: { "Content-Type": "application/json", ...corsHeaders } }
    );
  }

  // ---------------------------------------------------------------------
  // 2️⃣ Login endpoint – accepts Google ID token, issues Moosify session
  // ---------------------------------------------------------------------
  if (request.method === "POST" && pathname === "/api/login") {
    if (!env.GOOGLE_CLIENT_ID || !env.SESSION_SECRET) {
      return new Response(JSON.stringify({ error: "Login is not configured on this server" }), {
        status: 503,
        headers: { "Content-Type": "application/json", ...corsHeaders }
      });
    }
    let payload;
    try {
      payload = await readValidatedBody(request);
      if (!payload || typeof payload.credential !== "string") {
        throw new Error("Google ID token (credential) is required");
      }
    } catch (e) {
      return new Response(JSON.stringify({ error: e.message }), {
        status: 400,
        headers: { "Content-Type": "application/json", ...corsHeaders }
      });
    }

    const user = await validateGoogleIdToken(payload.credential, env.GOOGLE_CLIENT_ID);
    if (!user) {
      return new Response(JSON.stringify({ error: "Invalid Google ID token" }), {
        status: 401,
        headers: { "Content-Type": "application/json", ...corsHeaders }
      });
    }

    try {
      if (await isBanned(env, user.email)) {
        return new Response(JSON.stringify({ error: "This account is banned" }), {
          status: 403,
          headers: { "Content-Type": "application/json", ...corsHeaders }
        });
      }
    } catch (e) {
      console.error("Could not check bans", e); // every later request checks again
    }

    if (env.DB && user.sub) {
      try {
        user.sk = await upsertUser(env, user);
      } catch (e) {
        // Login should still work if the database is briefly unavailable
        console.error("Could not save user", e);
      }
    }

    const sessionToken = await makeSessionToken(user, env.SESSION_SECRET);
    return new Response(
      JSON.stringify({
        token: sessionToken,
        user: { email: user.email, name: user.name, picture: user.picture },
        persistence: !!env.DB,
        expiresIn: SESSION_TTL_SECONDS
      }),
      { status: 200, headers: { "Content-Type": "application/json", ...corsHeaders } }
    );
  }

  // Lucky moose: public, one roll per browser (the page remembers the answer)
  if (request.method === "POST" && pathname === "/api/lucky") {
    let result = null;
    if (env.DB) {
      try {
        result = await luckyRoll(env, ip);
      } catch (e) {
        console.error("Lucky roll failed", e);
      }
    }
    return new Response(JSON.stringify(result || { error: "No roll right now" }), {
      status: result ? 200 : 503,
      headers: { "Content-Type": "application/json", ...corsHeaders }
    });
  }

  // Open pages ask this now and then, so a storm reaches them without a reload
  if (pathname === "/api/storm" && request.method === "GET") {
    return new Response(JSON.stringify({ storm: await isStorming(env) }), {
      status: 200,
      headers: { "Content-Type": "application/json", ...corsHeaders }
    });
  }

  // Owner dashboard
  if (pathname.startsWith("/api/admin/")) {
    const user = await getAuthenticatedUser(request, env);
    let result = { status: 403, body: { error: "Owner only" } };
    if (env.DB && isOwner(env, user)) {
      try {
        result = await handleAdminRoute({ request, env, pathname, readBody: readValidatedBody });
      } catch (e) {
        console.error("Admin route failed", e);
        result = { status: 500, body: { error: "That did not work. Try again." } };
      }
    }
    return new Response(JSON.stringify(result.body), {
      status: result.status,
      headers: { "Content-Type": "application/json", ...corsHeaders }
    });
  }

  // ---------------------------------------------------------------------
  // Auth gate – Moosify session token required for protected routes.
  // Chat (/api/moosy or the Worker root) is public unless
  // CHAT_REQUIRES_LOGIN is "true".
  // ---------------------------------------------------------------------
  if (request.method === "POST" && pathname === "/api/logout") {
    const user = await getAuthenticatedUser(request, env);
    if (user?.sub && env.DB) {
      try {
        await endSessions(env, user.sub);
      } catch (e) {
        console.error("Could not end session", e);
        return new Response(JSON.stringify({ error: "Could not log out everywhere. Try again." }), {
          status: 500,
          headers: { "Content-Type": "application/json", ...corsHeaders }
        });
      }
    }
    return new Response(JSON.stringify({ loggedOut: true }), {
      status: 200,
      headers: { "Content-Type": "application/json", ...corsHeaders }
    });
  }

  const isChatRoute = pathname === "/api/moosy" || !pathname.startsWith("/api/");
  if (!isChatRoute || String(env.CHAT_REQUIRES_LOGIN || "").trim().toLowerCase() === "true") {
    const authResult = await requireAuth(request, env, corsHeaders);
    if (authResult) {
      return authResult;
    }
  }

  // ---------------------------------------------------------------------
  // Account data – saved chat, cart and demo orders (logged-in users only)
  // ---------------------------------------------------------------------
  if (pathname === "/api/me" || pathname.startsWith("/api/me/") || pathname === "/api/orders") {
    const user = await getAuthenticatedUser(request, env);
    try {
      const result = await handleAccountRoute({ request, env, pathname, user, readBody: readValidatedBody });
      if (result) {
        return new Response(JSON.stringify(result.body), {
          status: result.status,
          headers: { "Content-Type": "application/json", ...corsHeaders }
        });
      }
    } catch (e) {
      console.error("Account route failed", e);
      return new Response(JSON.stringify({ error: "Could not reach saved data. Try again." }), {
        status: 500,
        headers: { "Content-Type": "application/json", ...corsHeaders }
      });
    }
  }

  // ---------------------------------------------------------------------
  // Chat endpoint
  // ---------------------------------------------------------------------
  if (!isChatRoute) {
    return new Response(JSON.stringify({ error: "Not found" }), {
      status: 404,
      headers: { "Content-Type": "application/json", ...corsHeaders }
    });
  }

  if (request.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { "Content-Type": "application/json", ...corsHeaders }
    });
  }

  let payload;
  try {
    payload = await readValidatedBody(request);
    validateChatPayload(payload);
  } catch (e) {
    return new Response(JSON.stringify({ error: e.message }), {
      status: 400,
      headers: { "Content-Type": "application/json", ...corsHeaders }
    });
  }

  // Maintenance mode – CHAT_STATUS=down on the Worker, or the client says so
  if (env.CHAT_STATUS === "down" || payload.chatStatus === "down") {
    return new Response(JSON.stringify({ reply: "Our help desk chat is currently offline for testing. Check back soon!" }), {
      status: 200,
      headers: { "Content-Type": "application/json", ...corsHeaders }
    });
  }


  if (await aiIsOff(env)) {
    return new Response(JSON.stringify({ reply: "Moosy is switched off right now. Check back soon!" }), {
      status: 200,
      headers: { "Content-Type": "application/json", ...corsHeaders }
    });
  }

  // A banned account cannot chat while signed in
  const chatter = await getAuthenticatedUser(request, env, { allowBanned: true });
  if (chatter && (await isBanned(env, chatter.email))) {
    return new Response(JSON.stringify({ error: "This account is banned" }), {
      status: 403,
      headers: { "Content-Type": "application/json", ...corsHeaders }
    });
  }

  if (!(await chatAllowed(env, ip))) {
    return new Response(JSON.stringify({ error: "Moosy needs a break. Try again later." }), {
      status: 429,
      headers: { "Content-Type": "application/json", ...corsHeaders }
    });
  }

  const userMessage = payload.message || "";
  const mood = await moodPrompt(env);
  const messages = [{ role: "system", content: mood ? `${MOOSY_SYSTEM_PROMPT}\n\n${mood}` : MOOSY_SYSTEM_PROMPT }];
  const earlier = Array.isArray(payload.history) ? transcriptFromHistory(
    payload.history.map((entry) => ({ role: entry.role, content: entry.content.slice(0, MAX_FORWARDED_ENTRY_LENGTH) })),
    MAX_FORWARDED_HISTORY
  ) : null;
  if (earlier) messages.push({ role: "user", content: earlier });
  messages.push({ role: "user", content: userMessage });

  const providers = [
    {
      name: "Cerebras",
      url: "https://api.cerebras.ai/v1/chat/completions",
      model: "qwen-3.8-27b",
      key: env.CEREBRAS_API_KEY
    },
    {
      name: "Groq",
      url: "https://api.groq.com/openai/v1/chat/completions",
      model: "llama-3.1-8b-instant",
      key: env.GROQ_API_KEY
    },
  ];
  const providerAttempts = [];

  if (env.AI?.run) {
    try {
      const data = await env.AI.run("@cf/meta/llama-3.1-8b-instruct-fast", {
        messages,
        max_tokens: MAX_REPLY_TOKENS,
        temperature: 0.7
      });
      const reply = data?.response
        || data?.choices?.[0]?.message?.content
        || data?.result?.response
        || "";
      if (reply) {
        return new Response(JSON.stringify({ reply: reply.trim(), provider: "Cloudflare Workers AI" }), {
          status: 200,
          headers: { "Content-Type": "application/json", ...corsHeaders }
        });
      }
      providerAttempts.push("Workers AI:empty-reply");
    } catch (e) {
      providerAttempts.push("Workers AI:error");
    }
  } else {
    providerAttempts.push("Workers AI:missing-binding");
  }

  for (const p of providers) {
    if (!p.key) {
      providerAttempts.push(`${p.name}:missing-key`);
      continue;
    }
    try {
      const body = {
        model: p.model,
        messages,
        temperature: 0.7,
        max_tokens: MAX_REPLY_TOKENS
      };

      const resp = await fetch(p.url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${p.key}`
        },
        body: JSON.stringify(body)
      });

      if (resp.status === 429) {
        providerAttempts.push(`${p.name}:429`);
        continue;
      }
      if (!resp.ok) {
        providerAttempts.push(`${p.name}:${resp.status}`);
        continue;
      }

      const data = await resp.json();
      let reply = "";
      if (data.choices && data.choices[0]) {
        reply = data.choices[0].message?.content ?? data.choices[0].message ?? data.output_text ?? "";
      } else if (data.output) {
        reply = data.output;
      }
      if (reply) {
        return new Response(JSON.stringify({ reply: reply.trim() }), {
          status: 200,
          headers: { "Content-Type": "application/json", ...corsHeaders }
        });
      }
      providerAttempts.push(`${p.name}:empty-reply`);
    } catch (e) {
      providerAttempts.push(`${p.name}:network-error`);
      continue;
    }
  }

  const fallbackReply = "I’m here to help you with phones, donuts, rockets, flights, and cell plans. Ask me about any product or tell me what you’re looking for.";
  console.error("No AI answered", providerAttempts.join(", ")); // for the logs, not the visitor
  return new Response(JSON.stringify({ reply: fallbackReply, fallback: true }), {
    status: 200,
    headers: { "Content-Type": "application/json", ...corsHeaders }
  });
}
