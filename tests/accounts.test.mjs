import { describe, it, beforeEach } from "node:test";
import assert from "node:assert";
import { createHmac, createSign, generateKeyPairSync } from "node:crypto";
import worker from "../cloudflare-worker.js";
import { createFakeD1 } from "./helpers/d1.mjs";
import { scramble, open, chatOwner } from "../vault.js";

const SECRET = "test-session-secret";
let ipCounter = 0;
let DB;
let env;
let ANN;
let BOB;

const b64url = (value) => Buffer.from(typeof value === "string" ? value : JSON.stringify(value)).toString("base64url");

function tokenFor(sub, extra = {}) {
  const now = Math.floor(Date.now() / 1000);
  const head = b64url({ alg: "HS256", typ: "JWT" });
  const body = b64url({ email: `${sub}@moosify.com`, name: sub, sub, iat: now, exp: now + 3600, ...extra });
  const sig = createHmac("sha256", SECRET).update(`${head}.${body}`).digest("base64url");
  return `${head}.${body}.${sig}`;
}

function call(path, { method = "GET", token, body, rawBody } = {}, useEnv = env) {
  ipCounter += 1;
  const payload = rawBody ?? (body === undefined ? undefined : JSON.stringify(body));
  return worker.fetch(
    new Request(`https://api.example.com${path}`, {
      method,
      headers: {
        "cf-connecting-ip": `10.7.${Math.floor(ipCounter / 250)}.${ipCounter % 250}`,
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(payload !== undefined ? { "Content-Type": "application/json" } : {})
      },
      body: payload
    }),
    useEnv,
    {}
  );
}

const phone = { id: "ophone-o1", name: "OPhone O1", price: 199, quantity: 2 };
const donut = { id: "donut-sprinkle", name: "Rainbow Sprinkle Box", price: 18, quantity: 1 };

beforeEach(async () => {
  DB = createFakeD1();
  env = { SESSION_SECRET: SECRET, GOOGLE_CLIENT_ID: "test-client-id", DB };
  ANN = await scramble(env, "ann");
  BOB = await scramble(env, "bob");
  for (const id of ["ann", "bob"]) {
    await DB.prepare("INSERT INTO users (id, created_at, last_login_at) VALUES (?, 1, 1)").bind(id).run();
  }
});

describe("Account routes need a login", () => {
  for (const [method, path] of [
    ["GET", "/api/me/data"],
    ["PUT", "/api/me/cart"],
    ["POST", "/api/me/chat"],
    ["DELETE", "/api/me/chat"],
    ["GET", "/api/orders"],
    ["POST", "/api/orders"],
    ["DELETE", "/api/me"]
  ]) {
    it(`${method} ${path} returns 401 without a token`, async () => {
      const resp = await call(path, { method, body: method === "GET" || method === "DELETE" ? undefined : {} });
      assert.strictEqual(resp.status, 401);
    });
  }

  it("rejects a forged token", async () => {
    const resp = await call("/api/me/data", { token: "a.b.c" });
    assert.strictEqual(resp.status, 401);
  });

  it("returns 503 when no database is bound", async () => {
    const resp = await call("/api/me/data", { token: tokenFor("ann") }, { SESSION_SECRET: SECRET });
    assert.strictEqual(resp.status, 503);
  });

  it("auth-status says whether saving is available", async () => {
    const on = await (await call("/api/auth-status", { token: tokenFor("ann") })).json();
    assert.strictEqual(on.persistence, true);
    const off = await (await call("/api/auth-status", { token: tokenFor("ann") }, { SESSION_SECRET: SECRET })).json();
    assert.strictEqual(off.persistence, false);
  });
});

describe("Saved cart", () => {
  it("starts empty, saves, and replaces the whole cart", async () => {
    const token = tokenFor("ann");
    assert.deepStrictEqual((await (await call("/api/me/data", { token })).json()).cart, []);

    let resp = await call("/api/me/cart", { method: "PUT", token, body: { items: [phone, donut] } });
    assert.strictEqual(resp.status, 200);
    assert.deepStrictEqual((await (await call("/api/me/data", { token })).json()).cart, [phone, donut]);

    resp = await call("/api/me/cart", { method: "PUT", token, body: { items: [donut] } });
    assert.strictEqual(resp.status, 200);
    assert.deepStrictEqual((await (await call("/api/me/data", { token })).json()).cart, [donut]);

    await call("/api/me/cart", { method: "PUT", token, body: { items: [] } });
    assert.deepStrictEqual((await (await call("/api/me/data", { token })).json()).cart, []);
  });

  it("keeps each user's cart separate", async () => {
    await call("/api/me/cart", { method: "PUT", token: tokenFor("ann"), body: { items: [phone] } });
    const bob = await (await call("/api/me/data", { token: tokenFor("bob") })).json();
    assert.deepStrictEqual(bob.cart, []);
  });

  it("rejects bad carts", async () => {
    const token = tokenFor("ann");
    const bad = [
      { items: "nope" },
      { items: [{ ...phone, quantity: 0 }] },
      { items: [{ ...phone, quantity: 1.5 }] },
      { items: [{ ...phone, quantity: 101 }] },
      { items: [{ ...phone, id: "made-up" }] },
      { items: [{ ...phone, id: "" }] },
      { items: [phone, phone] },
      { items: Array.from({ length: 51 }, (_, i) => ({ ...phone, id: `p${i}` })) },
      {}
    ];
    for (const body of bad) {
      const resp = await call("/api/me/cart", { method: "PUT", token, body });
      assert.strictEqual(resp.status, 400, JSON.stringify(body).slice(0, 60));
    }
    assert.strictEqual((await call("/api/me/cart", { method: "PUT", token, rawBody: "{nope" })).status, 400);
    assert.deepStrictEqual((await (await call("/api/me/data", { token })).json()).cart, []);
  });
});

describe("Saved chat", () => {
  it("saves messages in order and restores them", async () => {
    const token = tokenFor("ann");
    const first = [{ role: "user", content: "hi" }, { role: "assistant", content: "Hey!" }];
    const second = [{ role: "user", content: "sell me a phone" }, { role: "assistant", content: "OPhone O1!" }];
    assert.strictEqual((await call("/api/me/chat", { method: "POST", token, body: { messages: first } })).status, 200);
    assert.strictEqual((await call("/api/me/chat", { method: "POST", token, body: { messages: second } })).status, 200);
    const data = await (await call("/api/me/data", { token })).json();
    assert.deepStrictEqual(data.chat, [...first, ...second]);
  });

  it("clear chat deletes only that user's messages", async () => {
    const msg = [{ role: "user", content: "hello" }];
    await call("/api/me/chat", { method: "POST", token: tokenFor("ann"), body: { messages: msg } });
    await call("/api/me/chat", { method: "POST", token: tokenFor("bob"), body: { messages: msg } });
    const resp = await call("/api/me/chat", { method: "DELETE", token: tokenFor("ann") });
    assert.strictEqual(resp.status, 200);
    assert.deepStrictEqual((await (await call("/api/me/data", { token: tokenFor("ann") })).json()).chat, []);
    assert.strictEqual((await (await call("/api/me/data", { token: tokenFor("bob") })).json()).chat.length, 1);
  });

  it("keeps only the latest 40, all in one row per user", async () => {
    const token = tokenFor("ann");
    for (let batch = 0; batch < 22; batch++) {
      const messages = Array.from({ length: 10 }, (_, i) => ({ role: "user", content: `m${batch * 10 + i}` }));
      await call("/api/me/chat", { method: "POST", token, body: { messages } });
    }
    const { chat } = await (await call("/api/me/data", { token })).json();
    assert.strictEqual(chat.length, 40);
    assert.strictEqual(chat.at(-1).content, "m219");
    assert.strictEqual(DB.rows("SELECT COUNT(*) AS n FROM chat_logs")[0].n, 1);
  });

  it("rejects bad messages", async () => {
    const token = tokenFor("ann");
    const bad = [
      { messages: [] },
      { messages: [{ role: "system", content: "x" }] },
      { messages: [{ role: "user", content: "" }] },
      { messages: [{ role: "user", content: "x".repeat(2001) }] },
      { messages: Array.from({ length: 11 }, () => ({ role: "user", content: "x" })) },
      {}
    ];
    for (const body of bad) {
      const resp = await call("/api/me/chat", { method: "POST", token, body });
      assert.strictEqual(resp.status, 400, JSON.stringify(body).slice(0, 60));
    }
  });
});

describe("Orders", () => {
  it("places a demo order, clears the saved cart and lists it", async () => {
    const token = tokenFor("ann");
    await call("/api/me/cart", { method: "PUT", token, body: { items: [phone, donut] } });
    const resp = await call("/api/orders", { method: "POST", token, body: { items: [phone, donut] } });
    assert.strictEqual(resp.status, 201);
    const { order } = await resp.json();
    assert.strictEqual(order.total, 416);
    assert.ok(order.id > 0);

    assert.deepStrictEqual((await (await call("/api/me/data", { token })).json()).cart, []);
    const { orders } = await (await call("/api/orders", { token })).json();
    assert.strictEqual(orders.length, 1);
    assert.strictEqual(orders[0].id, order.id);
    assert.strictEqual(orders[0].total, 416);
    assert.deepStrictEqual(orders[0].items, [phone, donut]);
  });

  it("lists newest first and never shows another user's orders", async () => {
    await call("/api/orders", { method: "POST", token: tokenFor("ann"), body: { items: [phone] } });
    await call("/api/orders", { method: "POST", token: tokenFor("ann"), body: { items: [donut] } });
    await call("/api/orders", { method: "POST", token: tokenFor("bob"), body: { items: [donut] } });
    const ann = (await (await call("/api/orders", { token: tokenFor("ann") })).json()).orders;
    assert.strictEqual(ann.length, 2);
    assert.strictEqual(ann[0].items[0].id, "donut-sprinkle");
    assert.strictEqual((await (await call("/api/orders", { token: tokenFor("bob") })).json()).orders.length, 1);
  });

  it("keeps only the newest 100 orders per user", async () => {
    const token = tokenFor("ann");
    for (let i = 0; i < 103; i++) {
      await call("/api/orders", { method: "POST", token, body: { items: [{ ...donut, quantity: (i % 5) + 1 }] } });
    }
    assert.strictEqual(DB.rows(`SELECT COUNT(*) AS n FROM orders WHERE user_id = '${ANN}'`)[0].n, 100);
    const oldest = DB.rows(`SELECT MIN(id) AS id FROM orders WHERE user_id = '${ANN}'`)[0].id;
    assert.strictEqual(oldest, 4);
    await call("/api/orders", { method: "POST", token: tokenFor("bob"), body: { items: [donut] } });
    assert.strictEqual(DB.rows(`SELECT COUNT(*) AS n FROM orders WHERE user_id = '${BOB}'`)[0].n, 1);
  });

  it("rejects an empty or invalid order", async () => {
    const token = tokenFor("ann");
    assert.strictEqual((await call("/api/orders", { method: "POST", token, body: { items: [] } })).status, 400);
    assert.strictEqual((await call("/api/orders", { method: "POST", token, body: { items: [{ ...phone, id: "made-up" }] } })).status, 400);
    assert.strictEqual(DB.rows("SELECT COUNT(*) AS n FROM orders")[0].n, 0);
  });
});

describe("Delete account", () => {
  it("removes the user and all of their data, and nobody else's", async () => {
    for (const who of ["ann", "bob"]) {
      const token = tokenFor(who);
      await call("/api/me/cart", { method: "PUT", token, body: { items: [phone] } });
      await call("/api/me/chat", { method: "POST", token, body: { messages: [{ role: "user", content: "hi" }] } });
      await call("/api/orders", { method: "POST", token, body: { items: [donut] } });
    }
    const resp = await call("/api/me", { method: "DELETE", token: tokenFor("ann") });
    assert.strictEqual(resp.status, 200);
    assert.strictEqual(DB.rows("SELECT COUNT(*) AS n FROM chat_logs")[0].n, 1);
    for (const table of ["cart_items", "orders"]) {
      assert.strictEqual(DB.rows(`SELECT COUNT(*) AS n FROM ${table} WHERE user_id = '${ANN}'`)[0].n, 0, table);
    }
    assert.strictEqual(DB.rows(`SELECT COUNT(*) AS n FROM users WHERE id = '${ANN}'`)[0].n, 0);
    assert.strictEqual(DB.rows(`SELECT COUNT(*) AS n FROM users WHERE id = '${BOB}'`)[0].n, 1);
    assert.strictEqual(DB.rows(`SELECT COUNT(*) AS n FROM orders WHERE user_id = '${BOB}'`)[0].n, 1);
  });

  it("a deleted account's still-valid token cannot write data back", async () => {
    const token = tokenFor("ann");
    await call("/api/me", { method: "DELETE", token });
    const cart = await call("/api/me/cart", { method: "PUT", token, body: { items: [phone] } });
    const chat = await call("/api/me/chat", { method: "POST", token, body: { messages: [{ role: "user", content: "hi" }] } });
    const order = await call("/api/orders", { method: "POST", token, body: { items: [donut] } });
    assert.strictEqual(cart.status, 401);
    assert.strictEqual(chat.status, 401);
    assert.strictEqual(order.status, 401);
    assert.strictEqual(DB.rows(`SELECT COUNT(*) AS n FROM cart_items WHERE user_id = '${ANN}'`)[0].n, 0);
    assert.strictEqual(DB.rows("SELECT COUNT(*) AS n FROM chat_logs")[0].n, 0);
    assert.strictEqual(DB.rows(`SELECT COUNT(*) AS n FROM orders WHERE user_id = '${ANN}'`)[0].n, 0);
  });
});

describe("Login creates the user", () => {
  it("saves the Google account on login and updates it on the next one", async () => {
    const { publicKey, privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
    const jwk = { ...publicKey.export({ format: "jwk" }), kid: "acct-key", alg: "RS256", use: "sig" };
    const realFetch = globalThis.fetch;
    globalThis.fetch = async () =>
      new Response(JSON.stringify({ keys: [jwk] }), { headers: { "Content-Type": "application/json", "Cache-Control": "max-age=3600" } });

    const googleToken = (name, overrides = {}) => {
      const now = Math.floor(Date.now() / 1000);
      const head = b64url({ alg: "RS256", kid: "acct-key", typ: "JWT" });
      const body = b64url({ iss: "https://accounts.google.com", aud: "test-client-id", sub: "g-123", email: "ann@moosify.com", email_verified: true, name, picture: "https://img/a.png", exp: now + 3600, ...overrides });
      const sig = createSign("RSA-SHA256").update(`${head}.${body}`).sign(privateKey, "base64url");
      return `${head}.${body}.${sig}`;
    };

    try {
      const resp = await call("/api/login", { method: "POST", body: { credential: googleToken("Ann") } });
      assert.strictEqual(resp.status, 200);
      const data = await resp.json();
      assert.strictEqual(data.persistence, true);
      const uid = await scramble(env, "g-123");
      let rows = DB.rows(`SELECT * FROM users WHERE id = '${uid}'`);
      assert.strictEqual(rows.length, 1);
      assert.ok(!/g-123|ann@|"Ann"|img/.test(JSON.stringify(rows)));

      await call("/api/login", { method: "POST", body: { credential: googleToken("Ann Renamed") } });
      rows = DB.rows(`SELECT * FROM users WHERE id = '${uid}'`);
      assert.strictEqual(rows.length, 1);
      assert.strictEqual(await open(env, "g-123:name", rows[0].name), "Ann Renamed");

      // A correctly signed Google token with no expiry must be refused
      const noExp = await call("/api/login", { method: "POST", body: { credential: googleToken("Ann", { exp: undefined }) } });
      assert.strictEqual(noExp.status, 401);

      // So must one whose email Google has not verified
      for (const email_verified of [false, undefined, "false"]) {
        const unverified = await call("/api/login", { method: "POST", body: { credential: googleToken("Ann", { email_verified }) } });
        assert.strictEqual(unverified.status, 401);
      }

      // The token we just got works on the account routes
      const me = await call("/api/me/data", { token: data.token });
      assert.strictEqual(me.status, 200);
    } finally {
      globalThis.fetch = realFetch;
    }
  });

  it("still logs in when the database is not bound", async () => {
    const resp = await call("/api/login", { method: "POST", body: { credential: "bad.token.here" } }, { SESSION_SECRET: SECRET, GOOGLE_CLIENT_ID: "x" });
    assert.strictEqual(resp.status, 401);
  });
});

describe("The database alone is unreadable", () => {
  const dump = () => JSON.stringify(["users", "chat_logs", "chat_messages", "cart_items", "orders"].map((t) => DB.rows(`SELECT * FROM ${t}`)));
  const messages = [{ role: "user", content: "my secret \u{1F98C}" }, { role: "assistant", content: "Safe with me" }];

  it("stores no readable ids, chat, cart or orders", async () => {
    const token = tokenFor("ann");
    await call("/api/me/chat", { method: "POST", token, body: { messages } });
    await call("/api/orders", { method: "POST", token, body: { items: [donut] } });
    await call("/api/me/cart", { method: "PUT", token, body: { items: [phone] } });
    for (const plain of ['"ann"', "secret", "Safe with", phone.id, phone.name, donut.name]) {
      assert.ok(!dump().includes(plain), plain);
    }
    const rows = DB.rows("SELECT owner, messages FROM chat_logs");
    assert.strictEqual(rows.length, 1);
    assert.match(rows[0].owner, /^[\u2200-\u223F]{22}$/);
    assert.ok(rows[0].messages instanceof Uint8Array);
    assert.ok(!Buffer.from(rows[0].messages).includes("secret"));
    assert.notStrictEqual(rows[0].owner, ANN); // cannot be matched to the users table
  });

  it("drops a chat that was edited or moved to someone else", async () => {
    const token = tokenFor("ann");
    await call("/api/me/chat", { method: "POST", token, body: { messages } });
    const [{ owner, messages: sealed }] = DB.rows("SELECT owner, messages FROM chat_logs");
    const bobOwner = await chatOwner(env, "bob");
    await DB.prepare("INSERT INTO chat_logs (owner, messages) VALUES (?, ?)").bind(bobOwner, sealed).run();
    await DB.prepare("UPDATE chat_logs SET messages = x'00ff00ff' WHERE owner = ?").bind(owner).run();
    for (const who of ["ann", "bob"]) {
      assert.deepStrictEqual((await (await call("/api/me/data", { token: tokenFor(who) })).json()).chat, []);
    }
  });

  it("loses nothing when two saves arrive at once", async () => {
    const token = tokenFor("ann");
    await Promise.all(["one", "two", "three"].map((content) =>
      call("/api/me/chat", { method: "POST", token, body: { messages: [{ role: "user", content }] } })
    ));
    const { chat } = await (await call("/api/me/data", { token })).json();
    assert.deepStrictEqual(chat.map((m) => m.content).sort(), ["one", "three", "two"]);
  });

  it("converts an account saved before scrambling, keeping its data", async () => {
    await DB.prepare("INSERT INTO users (id, email, name, created_at, last_login_at) VALUES ('old', 'old@moosify.com', 'Old Timer', 1, 1)").run();
    await DB.prepare("INSERT INTO chat_messages (user_id, role, content, created_at) VALUES ('old', 'user', 'old hello', 1)").run();
    await DB.prepare("INSERT INTO cart_items (user_id, product_id, name, price, quantity) VALUES ('old', ?, ?, ?, ?)").bind(phone.id, phone.name, phone.price, phone.quantity).run();
    await DB.prepare("INSERT INTO orders (user_id, total_cents, items_json, created_at) VALUES ('old', 1250, ?, 1)").bind(JSON.stringify([donut])).run();

    const token = tokenFor("old");
    for (let read = 0; read < 2; read++) {
      const data = await (await call("/api/me/data", { token })).json();
      assert.deepStrictEqual(data.chat, [{ role: "user", content: "old hello" }]);
      assert.deepStrictEqual(data.cart, [phone]);
    }
    assert.strictEqual(DB.rows("SELECT COUNT(*) AS n FROM chat_messages")[0].n, 0);
    const { orders } = await (await call("/api/orders", { token })).json();
    assert.strictEqual(orders[0].total, 12.5);
    assert.deepStrictEqual(orders[0].items, [donut]);
    for (const plain of ['"old"', "Old Timer", "old@", "old hello", phone.id, phone.name, donut.name, "1250"]) {
      assert.ok(!dump().includes(plain), plain);
    }
  });
});
