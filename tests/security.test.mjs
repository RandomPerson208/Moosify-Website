import { describe, it, beforeEach } from "node:test";
import assert from "node:assert";
import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import worker from "../cloudflare-worker.js";
import { CATALOG } from "../catalog.js";
import { DAILY_WRITE_BUDGET, upsertUser } from "../accounts.js";
import { CHAT_PER_DAY_PER_NETWORK, networkKey } from "../limits.js";
import { createFakeD1 } from "./helpers/d1.mjs";

const SECRET = "test-session-secret";
const b64url = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
let DB, env, ips = 0;

function token(extra = {}) {
  const now = Math.floor(Date.now() / 1000);
  const body = `${b64url({ alg: "HS256", typ: "JWT" })}.${b64url({ sub: "ann", iat: now, exp: now + 3600, ...extra })}`;
  return `${body}.${createHmac("sha256", SECRET).update(body).digest("base64url")}`;
}

function call(path, { method = "GET", auth, body, ip, useEnv = env } = {}) {
  ips += 1;
  return worker.fetch(new Request(`https://api.example.com${path}`, {
    method,
    headers: { "cf-connecting-ip": ip || `10.9.${Math.floor(ips / 250)}.${ips % 250}`, ...(auth ? { Authorization: `Bearer ${auth}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body)
  }), useEnv, {});
}

const signedIn = async (auth) => (await (await call("/api/auth-status", { auth })).json()).authenticated;
const addAnn = () => DB.prepare("INSERT INTO users (id, created_at, last_login_at) VALUES ('ann', 1, 1)").run();
const cart = (quantity) => ({ items: [{ id: "ophone-o1", quantity }] });

beforeEach(async () => {
  DB = createFakeD1();
  env = { SESSION_SECRET: SECRET, DB, AI: { run: async () => ({ response: "hi" }) } };
  await addAnn();
});

describe("Logout", () => {
  it("stops the token working, also after the account is made again", async () => {
    const auth = token();
    assert.strictEqual((await call("/api/logout", { method: "POST", auth })).status, 200);
    assert.strictEqual(await signedIn(auth), false);
    assert.strictEqual((await call("/api/me/data", { auth })).status, 401);
    await DB.prepare("DELETE FROM users").run();
    assert.strictEqual(await signedIn(auth), false);
  });

  it("keeps an old token out after the owner deletes and signs up again", async () => {
    const auth = token();
    assert.strictEqual((await call("/api/me", { method: "DELETE", auth })).status, 200);
    const sk = await upsertUser(env, { sub: "ann" });
    assert.strictEqual((await call("/api/me/data", { auth })).status, 401);
    assert.strictEqual((await call("/api/me/data", { auth: token({ sk }) })).status, 200);
  });

  it("ends a login 90 days after sign-in however often it was renewed", async () => {
    assert.strictEqual(await signedIn(token({ auth_time: Math.floor(Date.now() / 1000) - 91 * 86400 })), false);
  });
});

describe("Chat limits", () => {
  const chat = (ip, useEnv) => call("/", { method: "POST", body: { message: "hi" }, ip, useEnv });

  it("counts a whole IPv6 /64 as one visitor", async () => {
    assert.strictEqual(networkKey("2001:db8:1:2::1"), networkKey("2001:0db8:0001:0002:ffff:1:2:3"));
    assert.notStrictEqual(networkKey("2001:db8:1:2::1"), networkKey("2001:db8:1:3::1"));
    let blocked = 0;
    for (let i = 0; i < 40; i++) if ((await chat(`2001:db8:9:9::${i.toString(16)}`)).status === 429) blocked++;
    assert.strictEqual(blocked, 10);
  });

  it("stops one network at the daily cap", async () => {
    let ok = 0;
    const realNow = Date.now;
    let now = realNow();
    Date.now = () => now;
    try {
      for (let i = 0; i < CHAT_PER_DAY_PER_NETWORK + 5; i++) {
        if (i % 20 === 0) now += 61_000;
        if ((await chat("203.0.113.7")).status === 200) ok++;
      }
    } finally {
      Date.now = realNow;
    }
    assert.strictEqual(ok, CHAT_PER_DAY_PER_NETWORK);
  });

  it("obeys Cloudflare's limiter", async () => {
    const limited = { ...env, CHAT_LIMITER: { limit: async () => ({ success: false }) } };
    assert.strictEqual((await chat("203.0.113.8", limited)).status, 429);
  });
});

describe("Saving", () => {
  it("uses the shop's name and price, not the browser's", async () => {
    const items = [{ id: "ophone-o6", name: "free!", price: 0, quantity: 1 }];
    const { order } = await (await call("/api/orders", { method: "POST", auth: token(), body: { items } })).json();
    assert.strictEqual(order.total, 599);
    assert.strictEqual(order.items[0].name, "OPhone O6");
  });

  it("stops one account at its daily write budget", async () => {
    let status = 200, saves = 0;
    while (status === 200 && saves < DAILY_WRITE_BUDGET) {
      status = (await call("/api/me/cart", { method: "PUT", auth: token(), body: cart((saves++ % 2) + 1) })).status;
    }
    assert.strictEqual(status, 429);
    assert.ok(DB.rows("SELECT writes_used FROM users")[0].writes_used <= DAILY_WRITE_BUDGET);
  });

  it("keeps the budget used up when the account is deleted and made again, until tomorrow", async () => {
    const save = (auth, n) => call("/api/me/cart", { method: "PUT", auth, body: cart((n % 2) + 1) });
    let auth = token({ sk: await upsertUser(env, { sub: "ann" }) });
    for (let n = 0; n < DAILY_WRITE_BUDGET && (await save(auth, n)).status === 200; n++);

    for (let round = 0; round < 2; round++) {
      assert.strictEqual((await call("/api/me", { method: "DELETE", auth })).status, 200);
      auth = token({ sk: await upsertUser(env, { sub: "ann" }) });
      assert.strictEqual((await save(auth, 0)).status, 429);
    }
    assert.ok(!DB.rows("SELECT who FROM chat_usage").some(({ who }) => who.includes("ann")));

    const realNow = Date.now;
    Date.now = () => realNow() + 86_400_000;
    try {
      const now = Math.floor(Date.now() / 1000);
      auth = token({ sk: await upsertUser(env, { sub: "ann" }), iat: now, exp: now + 3600 });
      assert.strictEqual((await save(auth, 0)).status, 200);
      await call("/api/me", { method: "DELETE", auth });
      auth = token({ sk: await upsertUser(env, { sub: "ann" }), iat: now, exp: now + 3600 });
      assert.strictEqual((await save(auth, 0)).status, 200);
    } finally {
      Date.now = realNow;
    }
  });

  it("has the same products and prices as the website", () => {
    const js = readFileSync(new URL("../assets/moosify.js", import.meta.url), "utf8");
    const site = [...js.matchAll(/\{ id: "([^"]+)", name: "([^"]+)", description: "[^"]*", price: ([\d.]+) \}/g)];
    assert.deepStrictEqual(site.map(([, id, name, price]) => [id, { name, price: Number(price) }]), [...CATALOG]);
  });
});

describe("A login that cannot be checked", () => {
  it("is refused with 'try again', and accepted once the database is back", async () => {
    const sk = await upsertUser(env, { sub: "ann" });
    const now = Math.floor(Date.now() / 1000);
    const head = `${b64url({ alg: "HS256", typ: "JWT" })}.${b64url({ sub: "ann", sk, iat: now, exp: now + 3600 })}`;
    const token = `${head}.${createHmac("sha256", env.SESSION_SECRET).update(head).digest("base64url")}`;
    const broken = { ...env, DB: { prepare: () => { throw new Error("database down"); } } };
    const get = (path, useEnv, method = "GET") => worker.fetch(
      new Request(`https://api.example.com${path}`, { method, headers: { Authorization: `Bearer ${token}`, "cf-connecting-ip": "10.9.9.9" } }),
      useEnv,
      {}
    );
    for (const [path, method] of [["/api/auth-status"], ["/api/me/data"], ["/api/orders"], ["/api/logout", "POST"]]) {
      assert.strictEqual((await get(path, broken, method)).status, 503, path);
    }
    assert.strictEqual((await get("/api/me/data", env)).status, 200);
  });
});
