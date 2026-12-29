// Everything personal is scrambled before it reaches D1, so the database alone is unreadable.
// Both keys come from SESSION_SECRET: changing that secret makes saved data unreadable.
const encoder = new TextEncoder();

// Stored values are written with the 64 maths symbols from U+2200 upwards.
const FIRST_SYMBOL = 0x2200;
const SYMBOLS_ONLY = /^[\u2200-\u223F]+$/;
const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

const toSymbols = (bytes) =>
  [...btoa(String.fromCharCode(...bytes)).replace(/=+$/, "")]
    .map((c) => String.fromCharCode(FIRST_SYMBOL + B64.indexOf(c)))
    .join("");
const fromBase64 = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
const fromSymbols = (text) => fromBase64([...text].map((c) => B64[c.charCodeAt(0) - FIRST_SYMBOL]).join(""));

async function deriveKey(env, info, algorithm, usages) {
  const material = await crypto.subtle.importKey("raw", encoder.encode(env.SESSION_SECRET), "HKDF", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "HKDF", hash: "SHA-256", salt: new Uint8Array(), info: encoder.encode(info) },
    material,
    algorithm,
    false,
    usages
  );
}

// Working out the key is the slow part, and a list of names needs it once per name, so it is kept.
let kept = {};
async function dataKey(env) {
  const secret = env.SESSION_SECRET;
  if (!kept.key || kept.secret !== secret) {
    kept = { secret, key: await deriveKey(env, "moosify-chat-v1", { name: "AES-GCM", length: 256 }, ["encrypt", "decrypt"]) };
  }
  return kept.key;
}

// Stands in for a user or product id: always the same for the same input, and not reversible.
export async function scramble(env, value) {
  const key = await deriveKey(env, "moosify-id-v1", { name: "HMAC", hash: "SHA-256", length: 256 }, ["sign"]);
  return toSymbols(new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(value))));
}

// `context` holds the real user id and the kind of value, so ciphertext cannot be moved elsewhere.
const params = (iv, context) => ({ name: "AES-GCM", iv, additionalData: encoder.encode(context) });

export async function seal(env, context, text) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const sealed = new Uint8Array(await crypto.subtle.encrypt(params(iv, context), await dataKey(env), encoder.encode(text)));
  return toSymbols(new Uint8Array([...iv, ...sealed]));
}

async function decrypt(env, context, iv, sealed) {
  return new TextDecoder().decode(await crypto.subtle.decrypt(params(iv, context), await dataKey(env), sealed));
}

// Returns null when the stored value was altered or was sealed with another key.
export async function open(env, context, stored) {
  try {
    if (!SYMBOLS_ONLY.test(stored)) return null;
    const bytes = fromSymbols(stored);
    return await decrypt(env, context, bytes.slice(0, 12), bytes.slice(12));
  } catch {
    return null;
  }
}

// Reads a chat value saved before this file existed: "enc:v1:" ciphertext or plain text.
export async function openOldChat(env, context, stored) {
  if (!stored.startsWith("enc:v1:")) return stored;
  try {
    const [iv, sealed] = stored.slice(7).split(":").map(fromBase64);
    return await decrypt(env, context, iv, sealed);
  } catch {
    return null;
  }
}

// Chats are the bulk of the database, so they are kept as small as possible:
// compressed, then encrypted, then stored as raw bytes.
const pipe = async (bytes, transform) =>
  new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(transform)).arrayBuffer());

export async function chatOwner(env, sub) {
  return (await scramble(env, `chat:${sub}`)).slice(0, 22); // 132 bits of the keyed hash
}

export async function sealBytes(env, context, text) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const packed = await pipe(encoder.encode(text), new CompressionStream("deflate-raw"));
  const sealed = new Uint8Array(await crypto.subtle.encrypt(params(iv, context), await dataKey(env), packed));
  return new Uint8Array([...iv, ...sealed]);
}

// D1 hands a BLOB back as a plain array of numbers. Returns null if it was altered.
export async function openBytes(env, context, stored) {
  try {
    const bytes = new Uint8Array(stored);
    const packed = await crypto.subtle.decrypt(params(bytes.slice(0, 12), context), await dataKey(env), bytes.slice(12));
    return new TextDecoder().decode(await pipe(packed, new DecompressionStream("deflate-raw")));
  } catch {
    return null;
  }
}
