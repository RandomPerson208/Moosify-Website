// The owner's controls: lucky moose codes, bans, the AI off switch and the playroom.
// Who the owner is comes from the Worker secret ADMIN_EMAILS (comma separated).
import { scramble, seal, open } from "./vault.js";
import { take, CHAT_PER_DAY_TOTAL, PLAY_PER_DAY_TOTAL } from "./limits.js";

export const LUCKY_ROLLS_PER_DAY = 40; // per network; a whole school can share one
export const LUCKY_WINS_PER_DAY = 5;
export const DEFAULT_ODDS = 10; // percent of visitors who win
const MAX_ANNOUNCEMENT = 200;
const MAX_NAME = 40;

export const STORM_MINUTES = 10;
export const GEESE_MINUTES = 10;
export const GAMES = ["excuses", "courtroom", "pet-rock", "button"]; // the names in /playroom/<name>/
export const VISITS_COUNTED = 5000; // per game per day, so nobody can run up the database bill
const COURT = ["fair", "one", "two", "goose"]; // who wins every Tiny Courtroom case
const MOODS = {
  jolly: "",
  grumpy: "Today you are grumpy: grumble and sigh in a funny way, but stay kind, helpful and family-friendly.",
  sleepy: "Today you are very sleepy: yawn, drift off mid-thought now and then and mention naps, but still answer the question."
};

const readSetting = async (env, name) =>
  (await env.DB.prepare("SELECT value FROM settings WHERE name = ?").bind(name).first())?.value;
const writeSetting = (env, name, value) =>
  (value === null
    ? env.DB.prepare("DELETE FROM settings WHERE name = ?").bind(name)
    : env.DB.prepare("INSERT OR REPLACE INTO settings (name, value) VALUES (?, ?)").bind(name, value)
  ).run();
const readOdds = async (env) => Number((await readSetting(env, "lucky_odds")) ?? DEFAULT_ODDS);

const today = () => Math.floor(Date.now() / 86_400_000);
const moodOf = (settings) => (Object.hasOwn(MOODS, settings.mood) ? settings.mood : "jolly");
const closedGames = (settings) => GAMES.filter((game) => String(settings.games_closed || "").split(",").includes(game));
const msLeft = (until) => Math.max(0, (Number(until) || 0) - Date.now());

// Every setting in one read, since each page asks for most of them when it opens.
async function readSettings(env) {
  const { results } = await env.DB.prepare("SELECT name, value FROM settings").all();
  return Object.fromEntries(results.map((row) => [row.name, row.value]));
}
// The extras fall back to "off" if the database cannot be read.
async function readExtras(env) {
  if (!env.DB) return {};
  try {
    return await readSettings(env);
  } catch (e) {
    console.error("Could not read the settings", e);
    return {};
  }
}

export const moodPrompt = async (env) => MOODS[moodOf(await readExtras(env))];

// What every page is told once, when it opens. The storm and geese are milliseconds left; pages stop them by themselves.
const extrasFrom = (settings) => ({
  announcement: settings.announcement || "",
  stormLeft: msLeft(settings.storm_until),
  geeseLeft: msLeft(settings.geese_until),
  closedGames: closedGames(settings),
  court: COURT.includes(settings.court) ? settings.court : "fair"
});
export const siteExtras = async (env) => extrasFrom(await readExtras(env));

export async function countVisit(env, game) {
  if (!env.DB || !GAMES.includes(game)) return;
  try {
    await take(env, today(), `play:${game}`, VISITS_COUNTED);
  } catch (e) {
    console.error("Could not count a visit", e);
  }
}

// For the playroom's AI. Fails safe too: without it the games tell their written jokes.
export async function gameAiIsOff(env, game) {
  if (!env.DB) return false;
  try {
    const settings = await readSettings(env);
    return !!settings.ai_off || !!settings.games_ai_off || closedGames(settings).includes(game);
  } catch (e) {
    console.error("Could not read the games' AI switch", e);
    return true;
  }
}

const clean = (email) => String(email || "").trim().toLowerCase();
const banId = (env, email) => scramble(env, `ban:${clean(email)}`);

export const isOwner = (env, user) =>
  !!user?.email && String(env.ADMIN_EMAILS || "").split(",").map(clean).includes(clean(user.email));

export async function isBanned(env, email) {
  if (!env.DB || !email || isOwner(env, { email })) return false;
  return !!(await env.DB.prepare("SELECT 1 FROM bans WHERE id = ?").bind(await banId(env, email)).first());
}

// The off switch fails safe: if it cannot be read, the AI stays off.
export async function aiIsOff(env) {
  if (!env.DB) return false;
  try {
    return !!(await env.DB.prepare("SELECT 1 FROM settings WHERE name = 'ai_off'").first());
  } catch (e) {
    console.error("Could not read the AI switch", e);
    return true;
  }
}

// The kind of device, from what the browser says about itself. Only the kind is kept.
export function deviceOf(agent) {
  if (/Claude|Electron/i.test(agent)) return "Claude app";
  if (/iPhone|iPod/.test(agent)) return "iPhone";
  if (/iPad/.test(agent)) return "iPad";
  if (/CrOS/.test(agent)) return "Chromebook";
  if (/Android/.test(agent)) return /Mobile/.test(agent) ? "Android phone" : "Android tablet";
  if (/Windows/.test(agent)) return "Windows PC";
  if (/Macintosh/.test(agent)) return /Chrome\/|Firefox\//.test(agent) ? "Mac" : "Mac or iPad"; // Safari on an iPad says it is a Mac
  if (/Linux/.test(agent)) return "Linux computer";
  return "Unknown device";
}

// The server rolls and remembers winners, so only codes listed here are real.
export async function luckyRoll(env, network, agent = "") {
  const odds = await readOdds(env);
  if (odds === 0) return null; // paused: the browser asks again another day, so nobody is marked a loser
  const day = today();
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${day}:${network}`));
  const who = Array.from(new Uint8Array(digest).slice(0, 12), (b) => b.toString(16).padStart(2, "0")).join("");
  if (!(await take(env, day, `roll:${who}`, LUCKY_ROLLS_PER_DAY))) return null;
  if (Math.random() * 100 >= odds || !(await take(env, day, `win:${who}`, LUCKY_WINS_PER_DAY))) return { won: false };
  const code = crypto.randomUUID().replace(/-/g, "").slice(0, 8).toUpperCase();
  await env.DB.prepare("INSERT INTO lucky_codes (code, created_at, device) VALUES (?, ?, ?)").bind(code, Date.now(), deviceOf(agent)).run();
  return { won: true, code };
}

// The page only shows a winner their code after this. The first name sticks, so a borrowed screenshot cannot be renamed.
export async function nameWinner(env, { code, name: typed } = {}) {
  const fail = (status, error) => ({ status, body: { error } });
  const name = String(typed ?? "").normalize("NFC").replace(/\s+/g, " ").trim();
  if (name.length < 2 || name.length > MAX_NAME || !/^\p{L}[\p{L}\p{M} .'’-]*$/u.test(name)) return fail(400, "Type your name using letters only");
  const read = () => env.DB.prepare("SELECT name FROM lucky_codes WHERE code = ?").bind(String(code)).first();
  if (!(await read())) return fail(404, "This code is not valid anymore");
  const context = `lucky:${code}`;
  await env.DB.prepare("UPDATE lucky_codes SET name = ? WHERE code = ? AND name = ''").bind(await seal(env, context, name), code).run();
  const kept = await open(env, context, (await read())?.name || "");
  return kept === name ? { status: 200, body: { name } } : fail(409, "This code already has a name");
}

async function state(env) {
  const all = async (sql) => (await env.DB.prepare(sql).all()).results;
  const bans = [];
  for (const row of await all("SELECT id, email FROM bans")) {
    bans.push({ id: row.id, email: (await open(env, "ban", row.email)) || "(unreadable)" });
  }
  const settings = await readSettings(env);
  const extras = extrasFrom(settings);
  const counters = ["all", "games:all", ...GAMES.map((game) => `play:${game}`)];
  const { results } = await env.DB.prepare(`SELECT who, used FROM chat_usage WHERE day = ? AND who IN (${counters.map(() => "?").join(", ")})`)
    .bind(today(), ...counters).all();
  const used = Object.fromEntries(results.map((row) => [row.who, row.used]));
  const codes = await all("SELECT * FROM lucky_codes ORDER BY created_at DESC LIMIT 500");
  for (const row of codes) row.name = row.name ? (await open(env, `lucky:${row.code}`, row.name)) || "Unreadable name" : "";
  return {
    aiOff: !!settings.ai_off,
    gamesAiOff: !!settings.games_ai_off,
    chatUsed: used.all || 0,
    chatLimit: CHAT_PER_DAY_TOTAL,
    playUsed: used["games:all"] || 0,
    playLimit: PLAY_PER_DAY_TOTAL,
    announcement: extras.announcement,
    odds: Number(settings.lucky_odds ?? DEFAULT_ODDS),
    storm: extras.stormLeft > 0,
    geese: extras.geeseLeft > 0,
    mood: moodOf(settings),
    court: extras.court,
    games: GAMES.map((game) => ({ game, closed: extras.closedGames.includes(game), visits: used[`play:${game}`] || 0 })),
    codes,
    bans
  };
}

// Returns { status, body }. The caller has already checked that the user is the owner.
export async function handleAdminRoute({ request, env, pathname, readBody }) {
  const done = async () => ({ status: 200, body: await state(env) });
  const fail = (status, error) => ({ status, body: { error } });
  if (request.method === "GET" && pathname === "/api/admin/state") return done();
  if (request.method !== "POST") return fail(404, "Not found");
  let body;
  try {
    body = (await readBody(request)) || {};
  } catch (e) {
    return fail(400, e.message);
  }

  if (pathname === "/api/admin/ai" && typeof body.off === "boolean") {
    await env.DB.prepare(
      body.off ? "INSERT OR REPLACE INTO settings (name, value) VALUES ('ai_off', '1')" : "DELETE FROM settings WHERE name = 'ai_off'"
    ).run();
    return done();
  }
  if (pathname === "/api/admin/announce" && typeof body.text === "string") {
    const text = body.text.trim();
    if (text.length > MAX_ANNOUNCEMENT) return fail(400, `Keep it under ${MAX_ANNOUNCEMENT} characters`);
    await writeSetting(env, "announcement", text || null);
    return done();
  }
  if (pathname === "/api/admin/storm" && typeof body.on === "boolean") {
    await writeSetting(env, "storm_until", body.on ? String(Date.now() + STORM_MINUTES * 60_000) : null);
    return done();
  }
  if (pathname === "/api/admin/geese" && typeof body.on === "boolean") {
    await writeSetting(env, "geese_until", body.on ? String(Date.now() + GEESE_MINUTES * 60_000) : null);
    return done();
  }
  if (pathname === "/api/admin/games-ai" && typeof body.off === "boolean") {
    await writeSetting(env, "games_ai_off", body.off ? "1" : null);
    return done();
  }
  if (pathname === "/api/admin/games") {
    if (!Array.isArray(body.closed) || !body.closed.every((game) => GAMES.includes(game))) return fail(400, "Pick games from the list");
    await writeSetting(env, "games_closed", [...new Set(body.closed)].join(",") || null);
    return done();
  }
  if (pathname === "/api/admin/court") {
    if (!COURT.includes(body.winner)) return fail(400, "Pick a winner from the list");
    await writeSetting(env, "court", body.winner === "fair" ? null : body.winner);
    return done();
  }
  if (pathname === "/api/admin/mood") {
    if (!Object.hasOwn(MOODS, body.mood)) return fail(400, "Pick a mood from the list");
    await writeSetting(env, "mood", body.mood);
    return done();
  }
  if (pathname === "/api/admin/odds") {
    if (!Number.isInteger(body.percent) || body.percent < 0 || body.percent > 100) return fail(400, "Pick a whole number from 0 to 100");
    await writeSetting(env, "lucky_odds", String(body.percent));
    return done();
  }
  // One way only: a used code can never become valid again
  if (pathname === "/api/admin/claim" && typeof body.code === "string") {
    const result = await env.DB.prepare("UPDATE lucky_codes SET claimed = 1 WHERE code = ? AND claimed = 0").bind(body.code).run();
    return result.meta.changes > 0 ? done() : fail(409, "That code is not valid or was already redeemed");
  }
  if (pathname === "/api/admin/ban") {
    const email = clean(body.email);
    if (!/^[^@ ]+@[^@ ]+$/.test(email) || email.length > 200) return fail(400, "Type a whole email address");
    if (isOwner(env, { email })) return fail(400, "You cannot ban yourself");
    await env.DB.prepare("INSERT OR REPLACE INTO bans (id, email) VALUES (?, ?)")
      .bind(await banId(env, email), await seal(env, "ban", email)).run();
    return done();
  }
  if (pathname === "/api/admin/unban" && typeof body.id === "string") {
    await env.DB.prepare("DELETE FROM bans WHERE id = ?").bind(body.id).run();
    return done();
  }
  return fail(404, "Not found");
}
