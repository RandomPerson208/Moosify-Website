import { CATALOG } from "./catalog.js";

// Account data for logged-in users, stored in Cloudflare D1 (the DB binding).
// Every function here takes the already-verified session user, so a request can
// only ever touch rows that belong to its own Google account id.

const MAX_CHAT_ROWS = 200;
const MAX_CHAT_RETURNED = 40;
const MAX_CHAT_BATCH = 10;
const MAX_MESSAGE_LENGTH = 2000;
const MAX_CART_ITEMS = 50;
const MAX_ORDERS_RETURNED = 50;
const MAX_ORDERS_STORED = 100;
// Rows one account may write per day (the free database plan allows 100,000 for everyone).
export const DAILY_WRITE_BUDGET = 3000;

const randomKey = () => crypto.randomUUID();

// Chat text is stored encrypted (AES-GCM), so the database only holds ciphertext.
// The key comes from SESSION_SECRET: changing that secret makes older chats unreadable.
const CIPHER_PREFIX = "enc:v1:";
// Rows written before this date may still be plain text and get encrypted on first read.
// Plain text dated later was not written by this code, so it is ignored.
const PLAINTEXT_CUTOFF = Date.UTC(2027, 0, 1);
const encoder = new TextEncoder();

async function chatKey(env) {
  const material = await crypto.subtle.importKey("raw", encoder.encode(env.SESSION_SECRET), "HKDF", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "HKDF", hash: "SHA-256", salt: new Uint8Array(), info: encoder.encode("moosify-chat-v1") },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}

const toBase64 = (bytes) => btoa(String.fromCharCode(...bytes));
const fromBase64 = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

// The owner and role are authenticated too, so a row cannot be moved to another account or speaker.
const cipherParams = (iv, userId, role) => ({ name: "AES-GCM", iv, additionalData: encoder.encode(`${userId}:${role}`) });

async function encryptText(key, userId, role, text) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const sealed = await crypto.subtle.encrypt(cipherParams(iv, userId, role), key, encoder.encode(text));
  return `${CIPHER_PREFIX}${toBase64(iv)}:${toBase64(new Uint8Array(sealed))}`;
}

// Returns null when the stored value was altered or was sealed with another key.
async function decryptText(key, userId, role, stored) {
  try {
    const [iv, sealed] = stored.slice(CIPHER_PREFIX.length).split(":").map(fromBase64);
    const opened = await crypto.subtle.decrypt(cipherParams(iv, userId, role), key, sealed);
    return new TextDecoder().decode(opened);
  } catch {
    return null;
  }
}

function ok(body, status = 200) {
  return { status, body };
}

function fail(status, error) {
  return { status, body: { error } };
}

export async function upsertUser(env, user) {
  const now = Date.now();
  await env.DB.prepare(
    `INSERT INTO users (id, email, name, picture, created_at, last_login_at, session_key)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       email = excluded.email,
       name = excluded.name,
       picture = excluded.picture,
       last_login_at = excluded.last_login_at`
  ).bind(user.sub, user.email ?? null, user.name ?? null, user.picture ?? null, now, now, randomKey()).run();
  return (await findSession(env, user.sub))?.session_key ?? "";
}

export function findSession(env, userId) {
  return env.DB.prepare("SELECT session_key FROM users WHERE id = ?").bind(userId).first();
}

// Logging out: every token made before this stops working, on every device.
export async function endSessions(env, userId) {
  await env.DB.prepare("UPDATE users SET session_key = ? WHERE id = ?").bind(randomKey(), userId).run();
}

async function spendWrites(env, userId, rows) {
  const day = Math.floor(Date.now() / 86_400_000);
  const result = await env.DB.prepare(
    `UPDATE users SET writes_used = CASE WHEN writes_day = ? THEN writes_used ELSE 0 END + ?, writes_day = ?
     WHERE id = ? AND CASE WHEN writes_day = ? THEN writes_used ELSE 0 END + ? <= ${DAILY_WRITE_BUDGET}`
  ).bind(day, rows, day, userId, day, rows).run();
  return result.meta.changes > 0;
}

const tooMuch = () => fail(429, "You have saved a lot today. Saving starts again tomorrow.");

function validateCartItems(items, { allowEmpty }) {
  if (!Array.isArray(items) || items.length > MAX_CART_ITEMS) return null;
  if (!allowEmpty && items.length === 0) return null;
  const seen = new Set();
  const clean = [];
  for (const item of items) {
    if (!item || typeof item !== "object") return null;
    const { id, quantity } = item;
    const product = CATALOG.get(id); // name and price come from here, never from the browser
    if (!product || seen.has(id)) return null;
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 100) return null;
    seen.add(id);
    clean.push({ id, name: product.name, price: product.price, quantity });
  }
  return clean;
}

function validateChatMessages(messages) {
  if (!Array.isArray(messages) || messages.length === 0 || messages.length > MAX_CHAT_BATCH) return null;
  const clean = [];
  for (const entry of messages) {
    if (!entry || typeof entry !== "object") return null;
    if (entry.role !== "user" && entry.role !== "assistant") return null;
    if (typeof entry.content !== "string" || entry.content.length === 0 || entry.content.length > MAX_MESSAGE_LENGTH) return null;
    clean.push({ role: entry.role, content: entry.content });
  }
  return clean;
}

async function loadCart(env, userId) {
  const { results } = await env.DB.prepare(
    "SELECT product_id AS id, name, price, quantity FROM cart_items WHERE user_id = ? ORDER BY rowid"
  ).bind(userId).all();
  return results;
}

async function loadChat(env, userId) {
  const key = await chatKey(env);
  const { results } = await env.DB.prepare(
    "SELECT id, role, content, created_at FROM chat_messages WHERE user_id = ? ORDER BY id ASC"
  ).bind(userId).all();
  const chat = [];
  const upgrades = [];
  for (const { id, role, content, created_at: createdAt } of results) {
    if (content.startsWith(CIPHER_PREFIX)) {
      const text = await decryptText(key, userId, role, content);
      if (text !== null) chat.push({ role, content: text });
    } else if (createdAt < PLAINTEXT_CUTOFF) {
      chat.push({ role, content });
      upgrades.push(
        env.DB.prepare("UPDATE chat_messages SET content = ? WHERE id = ?")
          .bind(await encryptText(key, userId, role, content), id)
      );
    }
  }
  if (upgrades.length) await env.DB.batch(upgrades);
  return chat.slice(-MAX_CHAT_RETURNED);
}

function cartStatements(env, userId, items) {
  const statements = [env.DB.prepare("DELETE FROM cart_items WHERE user_id = ?").bind(userId)];
  for (const item of items) {
    statements.push(
      env.DB.prepare(
        "INSERT INTO cart_items (user_id, product_id, name, price, quantity) VALUES (?, ?, ?, ?, ?)"
      ).bind(userId, item.id, item.name, item.price, item.quantity)
    );
  }
  return statements;
}

// Returns { status, body } for account routes, or null when the path is not one of ours.
export async function handleAccountRoute({ request, env, pathname, user, readBody }) {
  const { method } = request;
  const isAccountPath = pathname === "/api/me" || pathname.startsWith("/api/me/") || pathname === "/api/orders";
  if (!isAccountPath) return null;
  if (!env.DB) return fail(503, "Saved accounts are not set up on this server");
  if (!user?.sub) return fail(401, "Authentication required. Please log in.");
  const userId = user.sub;
  // A token stays valid for 24 hours, so after DELETE /api/me it must not be able to
  // write rows for an account that no longer exists.
  const account = await env.DB.prepare("SELECT id FROM users WHERE id = ?").bind(userId).first();
  if (!account) return fail(401, "Account not found. Please log in again.");

  if (method === "GET" && pathname === "/api/me/data") {
    const [chat, cart] = await Promise.all([loadChat(env, userId), loadCart(env, userId)]);
    return ok({ chat, cart });
  }

  if (method === "PUT" && pathname === "/api/me/cart") {
    let items;
    try {
      items = validateCartItems((await readBody(request))?.items, { allowEmpty: true });
    } catch (e) {
      return fail(400, e.message);
    }
    if (!items) return fail(400, "Cart must be a list of up to 50 items with id, name, price and quantity");
    const saved = await loadCart(env, userId);
    if (JSON.stringify(saved) !== JSON.stringify(items)) {
      if (!(await spendWrites(env, userId, 2 + 2 * (saved.length + items.length)))) return tooMuch();
      await env.DB.batch(cartStatements(env, userId, items));
    }
    return ok({ cart: items });
  }

  if (method === "POST" && pathname === "/api/me/chat") {
    let messages;
    try {
      messages = validateChatMessages((await readBody(request))?.messages);
    } catch (e) {
      return fail(400, e.message);
    }
    if (!messages) return fail(400, "Messages must be 1-10 entries of {role, content}");
    if (!(await spendWrites(env, userId, 1 + 4 * messages.length))) return tooMuch();
    const now = Date.now();
    const key = await chatKey(env);
    const sealed = await Promise.all(messages.map((m) => encryptText(key, userId, m.role, m.content)));
    const statements = messages.map((m, i) =>
      env.DB.prepare("INSERT INTO chat_messages (user_id, role, content, created_at) VALUES (?, ?, ?, ?)")
        .bind(userId, m.role, sealed[i], now)
    );
    // Keep only the most recent rows so one account cannot grow without limit.
    statements.push(
      env.DB.prepare(
        `DELETE FROM chat_messages WHERE user_id = ? AND id NOT IN (
           SELECT id FROM chat_messages WHERE user_id = ? ORDER BY id DESC LIMIT ${MAX_CHAT_ROWS}
         )`
      ).bind(userId, userId)
    );
    await env.DB.batch(statements);
    return ok({ saved: messages.length });
  }

  if (method === "DELETE" && pathname === "/api/me/chat") {
    await env.DB.prepare("DELETE FROM chat_messages WHERE user_id = ?").bind(userId).run();
    return ok({ cleared: true });
  }

  if (method === "GET" && pathname === "/api/orders") {
    const { results } = await env.DB.prepare(
      `SELECT id, total_cents, items_json, created_at FROM orders WHERE user_id = ? ORDER BY id DESC LIMIT ${MAX_ORDERS_RETURNED}`
    ).bind(userId).all();
    return ok({
      orders: results.map((row) => ({
        id: row.id,
        total: row.total_cents / 100,
        items: JSON.parse(row.items_json),
        createdAt: row.created_at
      }))
    });
  }

  if (method === "POST" && pathname === "/api/orders") {
    let items;
    try {
      items = validateCartItems((await readBody(request))?.items, { allowEmpty: false });
    } catch (e) {
      return fail(400, e.message);
    }
    if (!items) return fail(400, "An order needs 1-50 items with id, name, price and quantity");
    if (!(await spendWrites(env, userId, 8 + 2 * items.length))) return tooMuch();
    const totalCents = items.reduce((sum, item) => sum + Math.round(item.price * 100) * item.quantity, 0);
    const results = await env.DB.batch([
      env.DB.prepare("INSERT INTO orders (user_id, total_cents, items_json, created_at) VALUES (?, ?, ?, ?)")
        .bind(userId, totalCents, JSON.stringify(items), Date.now()),
      env.DB.prepare("DELETE FROM cart_items WHERE user_id = ?").bind(userId),
      // Keep only the newest orders so one account cannot grow without limit.
      env.DB.prepare(
        `DELETE FROM orders WHERE user_id = ? AND id NOT IN (
           SELECT id FROM orders WHERE user_id = ? ORDER BY id DESC LIMIT ${MAX_ORDERS_STORED}
         )`
      ).bind(userId, userId)
    ]);
    return ok({ order: { id: results[0].meta.last_row_id, total: totalCents / 100, items } }, 201);
  }

  if (method === "DELETE" && pathname === "/api/me") {
    await env.DB.batch([
      env.DB.prepare("DELETE FROM chat_messages WHERE user_id = ?").bind(userId),
      env.DB.prepare("DELETE FROM cart_items WHERE user_id = ?").bind(userId),
      env.DB.prepare("DELETE FROM orders WHERE user_id = ?").bind(userId),
      env.DB.prepare("DELETE FROM users WHERE id = ?").bind(userId)
    ]);
    return ok({ deleted: true });
  }

  return null;
}
