import { CATALOG } from "./catalog.js";
import { scramble, seal, open, openOldChat, chatOwner, sealBytes, openBytes } from "./vault.js";

// Account data for logged-in users, stored in Cloudflare D1 (the DB binding).
// Every function here takes the already-verified session user, so a request can
// only ever touch rows that belong to its own Google account id.
// What gets stored is scrambled by vault.js; `uid` is the scrambled form of that id.

const MAX_CHAT_KEPT = 40;
const MAX_CHAT_BATCH = 10;
const MAX_MESSAGE_LENGTH = 2000;
const MAX_CART_ITEMS = 50;
const MAX_ORDERS_RETURNED = 50;
const MAX_ORDERS_STORED = 100;
// Rows one account may write per day (the free database plan allows 100,000 for everyone).
export const DAILY_WRITE_BUDGET = 3000;

const randomKey = () => crypto.randomUUID();

function ok(body, status = 200) {
  return { status, body };
}

function fail(status, error) {
  return { status, body: { error } };
}

const sealOptional = (env, context, value) => (value ? seal(env, context, value) : null);
const sealOrder = (env, sub, totalCents, items) => seal(env, `${sub}:order`, JSON.stringify({ totalCents, items }));
const sealCartItem = async (env, sub, item) => [
  await scramble(env, `${sub}:${item.id}`),
  await seal(env, `${sub}:cart`, JSON.stringify(item))
];

// Accounts saved before scrambling are converted the first time their owner comes back.
// Returns the scrambled id, and the user row if there is one.
async function findAccount(env, sub) {
  const uid = await scramble(env, sub);
  const byId = (id) => env.DB.prepare("SELECT * FROM users WHERE id = ?").bind(id).first();
  const row = await byId(uid);
  if (row) return { uid, row };
  const old = await byId(sub);
  if (!old) return { uid, row: null };

  // Every statement is keyed on the old id, so two requests converting at once do no harm.
  const rows = async (sql) => (await env.DB.prepare(sql).bind(sub).all()).results;
  const statements = [
    env.DB.prepare("UPDATE users SET id = ?, email = ?, name = ?, picture = ? WHERE id = ?").bind(
      uid,
      await sealOptional(env, `${sub}:email`, old.email),
      await sealOptional(env, `${sub}:name`, old.name),
      await sealOptional(env, `${sub}:picture`, old.picture),
      sub
    )
  ];
  for (const chat of await rows("SELECT id, role, content FROM chat_messages WHERE user_id = ?")) {
    const text = await openOldChat(env, `${sub}:${chat.role}`, chat.content);
    statements.push(
      env.DB.prepare("UPDATE chat_messages SET user_id = ?, content = ? WHERE id = ?")
        .bind(uid, text === null ? chat.content : await seal(env, `${sub}:${chat.role}`, text), chat.id)
    );
  }
  for (const item of await rows("SELECT product_id AS id, name, price, quantity FROM cart_items WHERE user_id = ? ORDER BY rowid")) {
    statements.push(
      env.DB.prepare(
        "UPDATE cart_items SET user_id = ?, product_id = ?, name = ?, price = 0, quantity = 0 WHERE user_id = ? AND product_id = ?"
      ).bind(uid, ...(await sealCartItem(env, sub, item)), sub, item.id)
    );
  }
  for (const order of await rows("SELECT id, total_cents, items_json FROM orders WHERE user_id = ?")) {
    statements.push(
      env.DB.prepare("UPDATE orders SET user_id = ?, total_cents = 0, items_json = ? WHERE id = ?")
        .bind(uid, await sealOrder(env, sub, order.total_cents, JSON.parse(order.items_json)), order.id)
    );
  }
  await env.DB.batch(statements);
  return { uid, row: await byId(uid) };
}

const today = () => Math.floor(Date.now() / 86_400_000);
// Where a deleted account's use of today's allowance is kept, so signing up again does not reset it.
// Cleared the next day along with the rest of chat_usage.
const savesId = async (env, sub) => `saves:${await scramble(env, `saves:${sub}`)}`;

export async function upsertUser(env, user) {
  const now = Date.now();
  const { uid } = await findAccount(env, user.sub);
  await env.DB.prepare(
    `INSERT INTO users (id, email, name, picture, created_at, last_login_at, session_key, writes_day, writes_used)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, COALESCE((SELECT used FROM chat_usage WHERE day = ? AND who = ?), 0))
     ON CONFLICT(id) DO UPDATE SET
       email = excluded.email,
       name = excluded.name,
       picture = excluded.picture,
       last_login_at = excluded.last_login_at`
  ).bind(
    uid,
    await sealOptional(env, `${user.sub}:email`, user.email),
    await sealOptional(env, `${user.sub}:name`, user.name),
    await sealOptional(env, `${user.sub}:picture`, user.picture),
    now,
    now,
    randomKey(),
    today(),
    today(),
    await savesId(env, user.sub)
  ).run();
  return (await findSession(env, user.sub))?.session_key ?? "";
}

export async function findSession(env, sub) {
  return (await findAccount(env, sub)).row;
}

// Logging out: every token made before this stops working, on every device.
export async function endSessions(env, sub) {
  const { uid } = await findAccount(env, sub);
  await env.DB.prepare("UPDATE users SET session_key = ? WHERE id = ?").bind(randomKey(), uid).run();
}

async function spendWrites(env, uid, rows) {
  const day = today();
  const result = await env.DB.prepare(
    `UPDATE users SET writes_used = CASE WHEN writes_day = ? THEN writes_used ELSE 0 END + ?, writes_day = ?
     WHERE id = ? AND CASE WHEN writes_day = ? THEN writes_used ELSE 0 END + ? <= ${DAILY_WRITE_BUDGET}`
  ).bind(day, rows, day, uid, day, rows).run();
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

// Cart and order rows keep their real values inside one sealed field; the number columns stay 0.
async function loadCart(env, sub, uid) {
  const { results } = await env.DB.prepare(
    "SELECT name FROM cart_items WHERE user_id = ? ORDER BY rowid"
  ).bind(uid).all();
  const items = await Promise.all(results.map((row) => open(env, `${sub}:cart`, row.name)));
  return items.filter((item) => item !== null).map((item) => JSON.parse(item));
}

// A chat is one row under an id used nowhere else, so it shows neither who it belongs to
// nor how many messages it holds. Returns the row's id, the stored value and the messages.
async function readChat(env, sub) {
  const owner = await chatOwner(env, sub);
  const row = await env.DB.prepare("SELECT messages FROM chat_logs WHERE owner = ?").bind(owner).first();
  const stored = row ? new Uint8Array(row.messages) : null;
  const text = stored ? await openBytes(env, `${sub}:chat`, stored) : null;
  return { owner, stored, messages: text === null ? [] : JSON.parse(text) };
}

// Writes only if the row is still as it was read, so two saves at once cannot lose messages.
async function changeChat(env, sub, change) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const { owner, stored, messages } = await readChat(env, sub);
    const next = await sealBytes(env, `${sub}:chat`, JSON.stringify(change(messages).slice(-MAX_CHAT_KEPT)));
    const write = stored === null
      ? env.DB.prepare("INSERT INTO chat_logs (owner, messages) VALUES (?, ?) ON CONFLICT(owner) DO NOTHING").bind(owner, next)
      : env.DB.prepare("UPDATE chat_logs SET messages = ? WHERE owner = ? AND messages = ?").bind(next, owner, stored);
    if ((await write.run()).meta.changes > 0) return;
  }
  throw new Error("Chat changed too often to save");
}

// Moves messages saved one per row into the single chat row.
async function gatherOldChat(env, sub, uid) {
  const { results } = await env.DB.prepare(
    "SELECT id, role, content FROM chat_messages WHERE user_id = ? ORDER BY id ASC"
  ).bind(uid).all();
  if (!results.length) return;
  const old = [];
  for (const { role, content } of results) {
    const text = await open(env, `${sub}:${role}`, content);
    if (text !== null) old.push({ role, content: text });
  }
  await changeChat(env, sub, (current) => (current.length ? current : old));
  await env.DB.prepare("DELETE FROM chat_messages WHERE user_id = ? AND id <= ?").bind(uid, results.at(-1).id).run();
}

async function cartStatements(env, sub, uid, items) {
  const statements = [env.DB.prepare("DELETE FROM cart_items WHERE user_id = ?").bind(uid)];
  for (const item of items) {
    statements.push(
      env.DB.prepare(
        "INSERT INTO cart_items (user_id, product_id, name, price, quantity) VALUES (?, ?, ?, 0, 0)"
      ).bind(uid, ...(await sealCartItem(env, sub, item)))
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
  const sub = user.sub;
  // A token stays valid for 24 hours, so after DELETE /api/me it must not be able to
  // write rows for an account that no longer exists.
  const { uid, row: account } = await findAccount(env, sub);
  if (!account) return fail(401, "Account not found. Please log in again.");

  await gatherOldChat(env, sub, uid);

  if (method === "GET" && pathname === "/api/me/data") {
    const [{ messages: chat }, cart] = await Promise.all([readChat(env, sub), loadCart(env, sub, uid)]);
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
    const saved = await loadCart(env, sub, uid);
    if (JSON.stringify(saved) !== JSON.stringify(items)) {
      if (!(await spendWrites(env, uid, 2 + 2 * (saved.length + items.length)))) return tooMuch();
      await env.DB.batch(await cartStatements(env, sub, uid, items));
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
    if (!(await spendWrites(env, uid, 1 + 4 * messages.length))) return tooMuch();
    await changeChat(env, sub, (current) => [...current, ...messages]);
    return ok({ saved: messages.length });
  }

  if (method === "DELETE" && pathname === "/api/me/chat") {
    await env.DB.prepare("DELETE FROM chat_logs WHERE owner = ?").bind(await chatOwner(env, sub)).run();
    return ok({ cleared: true });
  }

  if (method === "GET" && pathname === "/api/orders") {
    const { results } = await env.DB.prepare(
      `SELECT id, items_json, created_at FROM orders WHERE user_id = ? ORDER BY id DESC LIMIT ${MAX_ORDERS_RETURNED}`
    ).bind(uid).all();
    const orders = [];
    for (const row of results) {
      const stored = await open(env, `${sub}:order`, row.items_json);
      if (stored === null) continue;
      const { totalCents, items } = JSON.parse(stored);
      orders.push({ id: row.id, total: totalCents / 100, items, createdAt: row.created_at });
    }
    return ok({ orders });
  }

  if (method === "POST" && pathname === "/api/orders") {
    let items;
    try {
      items = validateCartItems((await readBody(request))?.items, { allowEmpty: false });
    } catch (e) {
      return fail(400, e.message);
    }
    if (!items) return fail(400, "An order needs 1-50 items with id, name, price and quantity");
    if (!(await spendWrites(env, uid, 8 + 2 * items.length))) return tooMuch();
    const totalCents = items.reduce((sum, item) => sum + Math.round(item.price * 100) * item.quantity, 0);
    const results = await env.DB.batch([
      env.DB.prepare("INSERT INTO orders (user_id, total_cents, items_json, created_at) VALUES (?, ?, ?, ?)")
        .bind(uid, 0, await sealOrder(env, sub, totalCents, items), Date.now()),
      env.DB.prepare("DELETE FROM cart_items WHERE user_id = ?").bind(uid),
      // Keep only the newest orders so one account cannot grow without limit.
      env.DB.prepare(
        `DELETE FROM orders WHERE user_id = ? AND id NOT IN (
           SELECT id FROM orders WHERE user_id = ? ORDER BY id DESC LIMIT ${MAX_ORDERS_STORED}
         )`
      ).bind(uid, uid)
    ]);
    return ok({ order: { id: results[0].meta.last_row_id, total: totalCents / 100, items } }, 201);
  }

  if (method === "DELETE" && pathname === "/api/me") {
    await env.DB.batch([
      env.DB.prepare(
        `INSERT INTO chat_usage (day, who, used)
         SELECT writes_day, ?, writes_used FROM users WHERE id = ? AND writes_day = ? AND writes_used > 0
         ON CONFLICT(day, who) DO UPDATE SET used = MAX(used, excluded.used)`
      ).bind(await savesId(env, sub), uid, today()),
      env.DB.prepare("DELETE FROM chat_logs WHERE owner = ?").bind(await chatOwner(env, sub)),
      env.DB.prepare("DELETE FROM cart_items WHERE user_id = ?").bind(uid),
      env.DB.prepare("DELETE FROM orders WHERE user_id = ?").bind(uid),
      env.DB.prepare("DELETE FROM users WHERE id = ?").bind(uid)
    ]);
    return ok({ deleted: true });
  }

  return null;
}
