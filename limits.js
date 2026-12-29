// Limits that stop one visitor from using up what everyone shares.

export const CHAT_PER_DAY_PER_NETWORK = 80;
export const CHAT_PER_DAY_TOTAL = 3000;
// The playroom's AI is counted apart from chat, so playing games never uses up Moosy.
// A joke costs 3 to 6 of the 10,000 units Cloudflare gives away each day, so 400 is about 1,600.
export const PLAY_PER_DAY_PER_NETWORK = 100; // a whole school can share one network
export const PLAY_PER_DAY_TOTAL = 400;

// A home or phone connection usually owns a whole IPv6 /64, so count it as one visitor.
export function networkKey(ip) {
  if (!ip.includes(":") || ip.includes(".")) return ip;
  const [head, tail] = ip.toLowerCase().split("::");
  const groups = head ? head.split(":") : [];
  if (tail !== undefined) {
    const end = tail ? tail.split(":") : [];
    while (groups.length + end.length < 8) groups.push("0");
    groups.push(...end);
  }
  return groups.slice(0, 4).map((g) => g.replace(/^0+(?=.)/, "")).join(":") + "::/64";
}

async function allowed(binding, key) {
  if (!binding) return true;
  try {
    return (await binding.limit({ key })).success;
  } catch {
    return true;
  }
}

// Adds one to today's count, unless it is already at the cap.
export async function take(env, day, who, cap) {
  const result = await env.DB.prepare(
    `INSERT INTO chat_usage (day, who, used) VALUES (?, ?, 1)
     ON CONFLICT(day, who) DO UPDATE SET used = used + 1 WHERE used < ${cap}`
  ).bind(day, who).run();
  return result.meta.changes > 0;
}

// kind is "" for chat or "games" for the playroom.
export async function chatAllowed(env, network, kind = "") {
  const prefix = kind && `${kind}:`;
  if (!(await allowed(env.CHAT_LIMITER, prefix + network))) return false;
  if (!(await allowed(env.CHAT_TOTAL_LIMITER, `${prefix}all`))) return false;
  if (!env.DB) return true;
  try {
    const day = Math.floor(Date.now() / 86_400_000);
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${day}:${network}`));
    const who = Array.from(new Uint8Array(digest).slice(0, 12), (b) => b.toString(16).padStart(2, "0")).join("");
    if (!(await take(env, day, prefix + who, kind ? PLAY_PER_DAY_PER_NETWORK : CHAT_PER_DAY_PER_NETWORK))) return false;
    if (!(await take(env, day, `${prefix}all`, kind ? PLAY_PER_DAY_TOTAL : CHAT_PER_DAY_TOTAL))) return false;
    await env.DB.prepare("DELETE FROM chat_usage WHERE day < ?").bind(day).run();
    return true;
  } catch (e) {
    console.error("Could not count chat use", e); // chat keeps working without the database
    return true;
  }
}
