// Shared by every playroom game.
let aiQuietUntil = 0; // after a "no", leave the AI alone for a minute
window.Playroom = {
  // Asks the AI for something new (play.js on the server). Gives null when it is off, busy, slow or
  // came back with something we won't show. The game then uses one of its written jokes.
  async ask(question) {
    if (Date.now() < aiQuietUntil) return null;
    try {
      const token = getSessionToken(); // this and apiBase are in moosify.js
      const response = await fetch(`${apiBase()}/api/play`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify(question),
        signal: AbortSignal.timeout(8000)
      });
      const answer = response.ok ? await response.json() : { off: true };
      if (!answer.off) return answer; // { skip: true } means use a written joke
    } catch {}
    aiQuietUntil = Date.now() + 60_000;
    return null;
  },
  // Some things aren't for a joke. "fights" also catches somebody being hurt by somebody else.
  serious: (text, fights = true) =>
    /suicid|\bself.?harm|\bkms\b|\b(kill|killing|hurt|hurting|harm|cut|cutting|hate) my ?self\b|\b(want to|wanna) (die|be dead)\b|\bend my life\b|\bwish i (was|were) dead\b/i.test(text) ||
    (fights && /\b(hits|beats|hurts|abuses|touches|touched) me\b/i.test(text)),
  SERIOUS: "No jokes for a second. If this is real, please tell a grown-up you trust today. In the US you can call or text 988 any time, for free.",

  $: (selector) => document.querySelector(selector),
  still: matchMedia("(prefers-reduced-motion: reduce)"), // .matches = the visitor asked for less motion
  // Deals every line once before any repeats, and never the same one twice in a row.
  deck(lines) {
    let left = [], last;
    return () => {
      if (!left.length) left = [...lines].sort(() => Math.random() - 0.5);
      if (left.length > 1 && left[left.length - 1] === last) left.unshift(left.pop());
      return (last = left.pop());
    };
  },
  el(tag, className = "", text = "") {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text; // never innerHTML: some of this is typed by players
    return node;
  },
  // Fixed drawings only. Never pass player text in here.
  art(svg, className = "") {
    const box = document.createElement("span");
    box.className = className;
    box.innerHTML = svg;
    return box;
  },
  GOOSE: `<svg viewBox="0 0 130 136" aria-hidden="true" stroke="#2b1d14" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round">
    <path d="M52 104V126M52 126H40M52 126H60M72 104V126M72 126H62M72 126H82" stroke="#f07d1f" stroke-width="5" fill="none"/>
    <path d="M12 74C10 64 20 62 30 70C42 58 60 58 70 64C74 52 68 42 68 28C68 14 78 7 89 9C101 11 105 21 101 32C97 43 95 52 98 66C103 92 86 108 60 108C34 108 16 96 12 74Z" fill="#fffaf0"/>
    <path d="M34 80C46 70 64 72 74 86C62 96 42 96 34 80Z" fill="#fff"/>
    <path d="M101 20L124 27L100 34Z" fill="#f07d1f"/>
    <circle cx="89" cy="22" r="3.2" fill="#2b1d14" stroke="none"/><path d="M80 12L95 17" fill="none"/></svg>`,
  donut: (icing = "#ff9ec4") => `<svg viewBox="0 0 60 60" aria-hidden="true" stroke="#2b1d14" stroke-width="3" stroke-linecap="round">
    <circle cx="30" cy="30" r="25" fill="#d99a52"/><circle cx="30" cy="30" r="20" fill="${icing}" stroke="none"/>
    <circle cx="30" cy="30" r="8" fill="#fbf3e4"/><path d="M18 20l4 3M38 16l-2 5M44 32l-5 1M36 44l-2-4M18 38l4-2" stroke="#fffaf0" fill="none"/></svg>`
};
