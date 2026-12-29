import { describe, it, beforeEach } from "node:test";
import assert from "node:assert";
import { createHmac } from "node:crypto";
import worker from "../cloudflare-worker.js";
import { deviceOf, LUCKY_WINS_PER_DAY, LUCKY_ROLLS_PER_DAY, STORM_MINUTES, GEESE_MINUTES, VISITS_COUNTED, gameAiIsOff } from "../admin.js";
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

async function call(path, { auth, body, ip, method, origin = "https://moosify.pizzamonster.org", agent = "Mozilla/5.0" } = {}) {
  ips += 1;
  const response = await worker.fetch(new Request(`https://api.example.com${path}`, {
    method: method || (body ? "POST" : "GET"),
    headers: { Origin: origin, "User-Agent": agent, "cf-connecting-ip": ip || `10.8.${Math.floor(ips / 250)}.${ips % 250}`, ...(auth ? { Authorization: `Bearer ${auth}` } : {}) },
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

  it("send and call off the geese", async () => {
    assert.strictEqual((await call("/api/admin/geese", { auth: kid, body: { on: true } })).status, 403);
    assert.strictEqual((await call("/api/admin/geese", { auth: boss, body: { on: true } })).geese, true);
    const { geeseLeft } = await call("/api/auth-status");
    assert.ok(geeseLeft > 0 && geeseLeft <= GEESE_MINUTES * 60_000, String(geeseLeft));
    await call("/api/admin/geese", { auth: boss, body: { on: false } });
    assert.strictEqual((await call("/api/auth-status")).geeseLeft, 0);
  });

  it("close and open playroom games", async () => {
    assert.strictEqual((await call("/api/admin/games", { auth: kid, body: { closed: ["button"] } })).status, 403);
    assert.deepStrictEqual((await call("/api/auth-status")).closedGames, []);
    const { games } = await call("/api/admin/games", { auth: boss, body: { closed: ["button", "excuses", "button"] } });
    assert.deepStrictEqual(games.filter((g) => g.closed).map((g) => g.game), ["excuses", "button"]);
    assert.deepStrictEqual((await call("/api/auth-status")).closedGames, ["excuses", "button"]);
    assert.strictEqual(await gameAiIsOff(env, "button"), true);
    assert.strictEqual(await gameAiIsOff(env, "courtroom"), false);
    for (const closed of ["button", ["checkout"], undefined]) {
      assert.strictEqual((await call("/api/admin/games", { auth: boss, body: { closed } })).status, 400);
    }
    await call("/api/admin/games", { auth: boss, body: { closed: [] } });
    assert.deepStrictEqual((await call("/api/auth-status")).closedGames, []);
  });

  it("count visits to each game, up to a daily cap", async () => {
    for (const game of ["button", "button", "pet-rock", "checkout", "all"]) await call(`/api/auth-status?game=${game}`);
    await call("/api/auth-status");
    const visits = async () => Object.fromEntries((await call("/api/admin/state", { auth: boss })).games.map((g) => [g.game, g.visits]));
    assert.deepStrictEqual(await visits(), { excuses: 0, courtroom: 0, "pet-rock": 1, button: 2 });
    assert.deepStrictEqual(env.DB.rows("SELECT who FROM chat_usage ORDER BY who").map((r) => r.who), ["play:button", "play:pet-rock"]);
    await env.DB.prepare("UPDATE chat_usage SET used = ? WHERE who = 'play:button'").bind(VISITS_COUNTED).run();
    await call("/api/auth-status?game=button");
    assert.strictEqual((await visits()).button, VISITS_COUNTED);
  });

  it("turn the AI off in the games only, or everywhere", async () => {
    await call("/api/admin/games-ai", { auth: boss, body: { off: true } });
    assert.strictEqual(await gameAiIsOff(env, "excuses"), true);
    assert.strictEqual((await chat()).reply, "from the AI");
    await call("/api/admin/games-ai", { auth: boss, body: { off: false } });
    assert.strictEqual(await gameAiIsOff(env, "excuses"), false);
    await call("/api/admin/ai", { auth: boss, body: { off: true } });
    assert.strictEqual(await gameAiIsOff(env, "excuses"), true);
    assert.strictEqual(await gameAiIsOff({ DB: { prepare() { throw new Error("down"); } } }, "excuses"), true);
  });

  it("show how much AI was used today", async () => {
    await chat();
    const { chatUsed, chatLimit, playUsed, playLimit } = await call("/api/admin/state", { auth: boss });
    assert.deepStrictEqual([chatUsed, playUsed], [1, 0]);
    assert.ok(chatLimit > 0 && playLimit > 0);
  });

  it("rig the court", async () => {
    assert.strictEqual((await call("/api/auth-status")).court, "fair");
    for (const winner of ["one", "two", "goose", "fair"]) {
      assert.strictEqual((await call("/api/admin/court", { auth: boss, body: { winner } })).court, winner);
      assert.strictEqual((await call("/api/auth-status")).court, winner);
    }
    assert.strictEqual((await call("/api/admin/court", { auth: boss, body: { winner: "me" } })).status, 400);
    assert.strictEqual((await call("/api/admin/court", { auth: kid, body: { winner: "one" } })).status, 403);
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

  it("never give a lucky code to a robot or a copy of the site", async () => {
    await call("/api/admin/odds", { auth: boss, body: { percent: 100 } });
    for (const visitor of [{ origin: "https://moosify-website-abc.vercel.app" }, { origin: "" }, { agent: "vercel-screenshot/1.0" }, { agent: "Mozilla/5.0 (compatible; Googlebot/2.1)" }, { agent: "Mozilla/5.0 HeadlessChrome/130.0" }]) {
      assert.strictEqual((await call("/api/lucky", { method: "POST", ...visitor })).status, 503, JSON.stringify(visitor));
    }
    assert.deepStrictEqual((await call("/api/admin/state", { auth: boss })).codes, []);
    assert.strictEqual((await call("/api/lucky", { method: "POST" })).won, true);
  });

  it("show what kind of device won a code, and nothing else about it", async () => {
    await call("/api/admin/odds", { auth: boss, body: { percent: 100 } });
    const agent = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1";
    const { code } = await call("/api/lucky", { method: "POST", agent });
    await env.DB.prepare("INSERT INTO lucky_codes (code, created_at) VALUES ('OLDCODE1', 1)").run(); // won before devices were kept
    const { codes } = await call("/api/admin/state", { auth: boss });
    assert.deepStrictEqual(codes.map((c) => [c.code, c.device]), [[code, "iPhone"], ["OLDCODE1", ""]]);
    assert.deepStrictEqual(Object.keys(codes[0]).sort(), ["claimed", "code", "created_at", "device", "name"]);
    for (const [device, says] of Object.entries({
      Chromebook: "Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36",
      "Windows PC": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36",
      Mac: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36",
      "Mac or iPad": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15",
      "Android phone": "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Mobile Safari/537.36",
      "Android tablet": "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36",
      "Unknown device": ""
    })) assert.strictEqual(deviceOf(says), device);
  });

  it("take a winner's name once, and keep it scrambled", async () => {
    await call("/api/admin/odds", { auth: boss, body: { percent: 100 } });
    const { code } = await call("/api/lucky", { method: "POST" });
    const give = (name, to = code) => call("/api/lucky/name", { body: { code: to, name } });
    const listed = async () => (await call("/api/admin/state", { auth: boss })).codes[0].name;
    for (const bad of ["", " ", "A", "12345", "<b>Sam</b>", "x".repeat(41), null, { a: 1 }]) {
      assert.strictEqual((await give(bad)).status, 400, JSON.stringify(bad));
    }
    assert.strictEqual(await listed(), "");
    assert.strictEqual((await give("Sam R", "FAKE1234")).status, 404);
    assert.strictEqual((await call("/api/lucky/name", { body: { name: "Sam R" } })).status, 404);
    assert.strictEqual((await give("  Zoë   O'Neil-R. ")).name, "Zoë O'Neil-R.");
    assert.strictEqual((await give("Zoë O'Neil-R.")).status, 200); // sent twice after a bad connection
    assert.strictEqual((await give("Somebody Else")).status, 409);
    assert.strictEqual(await listed(), "Zoë O'Neil-R.");
    assert.doesNotMatch(JSON.stringify(env.DB.rows("SELECT * FROM lucky_codes")), /Neil/);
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
