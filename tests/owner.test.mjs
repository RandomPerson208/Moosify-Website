import { describe, it, beforeEach } from "node:test";
import assert from "node:assert";
import { createHmac } from "node:crypto";
import worker from "../cloudflare-worker.js";
import { LUCKY_WINS_PER_DAY, LUCKY_ROLLS_PER_DAY, STORM_MINUTES } from "../admin.js";
import { upsertUser } from "../accounts.js";
import { createFakeD1 } from "./helpers/d1.mjs";

const SECRET = "test-session-secret";
const b64url = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
let env, boss, kid, ips = 0;

async function signIn(sub, email) {
  const sk = await upsertUser(env, { sub, email });
  const now = Math.floor(Date.now() / 1000);
  const body = `${b64url({ alg: "HS256", typ: "JWT" })}.${b64url({ sub, email, sk, iat: now, exp: now + 3600 })}`;
  return `${body}.${createHmac("sha256", SECRET).update(body).digest("base64url")}`;
}

async function call(path, { auth, body, ip, method } = {}) {
  ips += 1;
  const response = await worker.fetch(new Request(`https://api.example.com${path}`, {
    method: method || (body ? "POST" : "GET"),
    headers: { "cf-connecting-ip": ip || `10.8.${Math.floor(ips / 250)}.${ips % 250}`, ...(auth ? { Authorization: `Bearer ${auth}` } : {}) },
    body: body ? JSON.stringify(body) : undefined
  }), env, {});
  return { status: response.status, ...(await response.json()) };
}

const chat = (auth) => call("/api/moosy", { auth, body: { message: "hi" } });

beforeEach(async () => {
  env = { SESSION_SECRET: SECRET, ADMIN_EMAILS: "Boss@example.com", DB: createFakeD1(), AI: { run: async () => ({ response: "from the AI" }) } };
  boss = await signIn("boss", "boss@example.com");
  kid = await signIn("kid", "kid@example.com");
});

describe("Owner controls", () => {
  it("are closed to everyone else", async () => {
    for (const auth of [undefined, kid]) {
      assert.strictEqual((await call("/api/admin/state", { auth })).status, 403);
      assert.strictEqual((await call("/api/admin/ai", { auth, body: { off: true } })).status, 403);
    }
    assert.strictEqual((await call("/api/auth-status", { auth: boss })).owner, true);
    assert.strictEqual((await call("/api/auth-status", { auth: kid })).owner, undefined);
  });

  it("switch the AI off and on", async () => {
    await call("/api/admin/ai", { auth: boss, body: { off: true } });
    assert.match((await chat()).reply, /switched off/);
    await call("/api/admin/ai", { auth: boss, body: { off: false } });
    assert.strictEqual((await chat()).reply, "from the AI");
  });

  it("ban and unban an account", async () => {
    const { bans } = await call("/api/admin/ban", { auth: boss, body: { email: " Kid@Example.com " } });
    assert.strictEqual(bans[0].email, "kid@example.com");
    assert.strictEqual((await chat(kid)).status, 403);
    assert.strictEqual((await call("/api/me/data", { auth: kid })).status, 401);
    assert.doesNotMatch(JSON.stringify(env.DB.rows("SELECT * FROM bans")), /example/);
    await call("/api/admin/unban", { auth: boss, body: { id: bans[0].id } });
    assert.strictEqual((await chat(kid)).status, 200);
    assert.strictEqual((await call("/api/admin/ban", { auth: boss, body: { email: "boss@example.com" } })).status, 400);
  });

  it("post and take down an announcement", async () => {
    assert.strictEqual((await call("/api/admin/announce", { auth: kid, body: { text: "hi" } })).status, 403);
    await call("/api/admin/announce", { auth: boss, body: { text: " Snow day " } });
    assert.strictEqual((await call("/api/auth-status")).announcement, "Snow day");
    assert.strictEqual((await call("/api/admin/announce", { auth: boss, body: { text: "x".repeat(201) } })).status, 400);
    await call("/api/admin/announce", { auth: boss, body: { text: "" } });
    assert.strictEqual((await call("/api/auth-status")).announcement, "");
  });

  it("start and stop a snow storm", async () => {
    assert.strictEqual((await call("/api/admin/storm", { auth: kid, body: { on: true } })).status, 403);
    await call("/api/admin/storm", { auth: boss, body: { on: true } });
    const { stormLeft } = await call("/api/auth-status");
    assert.ok(stormLeft > 0 && stormLeft <= STORM_MINUTES * 60_000, String(stormLeft));
    assert.strictEqual((await call("/api/admin/state", { auth: boss })).storm, true);
    await call("/api/admin/storm", { auth: boss, body: { on: false } });
    assert.strictEqual((await call("/api/auth-status")).stormLeft, 0);
  });

  it("set Moosy's mood in the system prompt", async () => {
    let system;
    env.AI.run = async (model, { messages }) => ((system = messages[0].content), { response: "ok" });
    await call("/api/admin/mood", { auth: boss, body: { mood: "grumpy" } });
    await chat();
    assert.match(system, /grumpy/);
    await call("/api/admin/mood", { auth: boss, body: { mood: "jolly" } });
    await chat();
    assert.doesNotMatch(system, /Today you are/);
    assert.strictEqual((await call("/api/admin/mood", { auth: boss, body: { mood: "toString" } })).status, 400);
  });

  it("change the lucky odds, with 0 pausing the giveaway", async () => {
    await call("/api/admin/odds", { auth: boss, body: { percent: 0 } });
    assert.strictEqual((await call("/api/lucky", { method: "POST" })).status, 503);
    await call("/api/admin/odds", { auth: boss, body: { percent: 100 } });
    assert.strictEqual((await call("/api/lucky", { method: "POST" })).won, true);
    assert.strictEqual((await call("/api/admin/odds", { auth: boss, body: { percent: 101 } })).status, 400);
  });

  it("list only server-made codes, capped per network, and mark them claimed", async () => {
    const realRandom = Math.random;
    Math.random = () => 0;
    let wins = 0;
    try {
      for (let i = 0; i < LUCKY_ROLLS_PER_DAY + 2; i++) {
        if ((await call("/api/lucky", { method: "POST", ip: "203.0.113.9" })).won) wins++;
      }
    } finally {
      Math.random = realRandom;
    }
    assert.strictEqual(wins, LUCKY_WINS_PER_DAY);
    const { codes } = await call("/api/admin/state", { auth: boss });
    assert.strictEqual(codes.length, LUCKY_WINS_PER_DAY);
    const after = await call("/api/admin/claim", { auth: boss, body: { code: codes[0].code } });
    assert.strictEqual(after.codes.filter((c) => c.claimed).length, 1);
    for (const code of [codes[0].code, "FAKE1234"]) {
      assert.strictEqual((await call("/api/admin/claim", { auth: boss, body: { code } })).status, 409);
    }
  });
});
