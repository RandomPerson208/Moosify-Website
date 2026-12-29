// Moosify Christmas: a layer on top of winter/. Loaded by every page Dec 1 – Jan 10.
// Santa hats, string lights and the wrapping paper are all in theme.css.
(function () {
  const winter = window.moosifyWinter;
  if (!winter) return;
  const $ = (s) => document.querySelector(s), header = $(".site-header");
  const el = (tag, cls, html = "", attrs = {}) => {
    const n = document.createElement(tag); n.className = cls; n.innerHTML = html;
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    return n;
  };
  // deals every line once before any repeats
  const deck = (lines) => { let left = []; return () => { if (!left.length) left = [...lines].sort(() => Math.random() - .5); return left.pop(); }; };
  $(".w-toast").setAttribute("role", "status");

  // --- red banner ---
  winter.banner(["❄ ORDER BEFORE MOOSY CLAUS LEAVES TOWN"]);

  // --- string lights, with a sleigh bell hanging off the end ---
  header.prepend(el("div", "c-lights", "", { "aria-hidden": "true" }));
  const bell = el("button", "c-bell", `<svg viewBox="0 0 40 46" aria-hidden="true" stroke="#2b1d14" stroke-width="2.5" stroke-linecap="round"><path d="M20 0V10" /><circle cx="20" cy="27" r="16" fill="#f0b429"/><path d="M5 25H35M20 31V42" fill="none"/><circle cx="20" cy="31" r="3" fill="#2b1d14"/><path d="M11 19C13 16 15 15 18 14" stroke="#fffaf0" fill="none"/></svg>`,
    { type: "button", "aria-label": "Sleigh bells", "aria-pressed": "false", title: "Sleigh bells" });
  header.appendChild(bell);

  // Jingle Bells (1857), [note, beats]. Silent until the bell is pressed.
  const HALF = "E1 E1 E2 E1 E1 E2 E1 G1 C1.5 D.5 E4 F1 F1 F1.5 F.5 F1 E1 E1 E.5 E.5 ";
  const TUNE = (HALF + "E1 D1 D1 E1 D2 G2 " + HALF + "G1 G1 F1 D1 C4").split(" ").map((n) => [n[0], +n.slice(1)]);
  const HZ = { C: 523.25, D: 587.33, E: 659.25, F: 698.46, G: 783.99 }, BEAT = .29;
  let audio, refill;
  function ring() {
    const out = audio.createGain(); out.gain.value = .2; out.connect(audio.destination);
    const hiss = audio.createBuffer(1, audio.sampleRate / 10, audio.sampleRate), d = hiss.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3;
    const ding = (hz, at, loud, long) => {
      const o = audio.createOscillator(), g = audio.createGain(); o.frequency.value = hz;
      g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(loud, at + .005); g.gain.exponentialRampToValueAtTime(.001, at + long);
      o.connect(g).connect(out); o.start(at); o.stop(at + long);
    };
    const shake = (at, loud) => {
      const s = audio.createBufferSource(), f = audio.createBiquadFilter(), g = audio.createGain();
      s.buffer = hiss; f.type = "highpass"; f.frequency.value = 6500; g.gain.value = loud; s.connect(f).connect(g).connect(out); s.start(at);
    };
    let end = audio.currentTime + .1;
    const pass = () => {
      let beats = 0;
      for (const [note, len] of TUNE) { const at = end + beats * BEAT; ding(HZ[note], at, .5, .9); ding(HZ[note] * 2.76, at, .12, .3); beats += len; }
      for (let i = 0; i < beats * 2; i++) shake(end + i * BEAT / 2, i % 2 ? .35 : .9);
      end += beats * BEAT;
    };
    pass(); refill = setInterval(() => { if (end - audio.currentTime < 3) pass(); }, 1000);
  }
  bell.addEventListener("click", () => {
    if (audio) { clearInterval(refill); audio.close(); audio = null; }
    else try { audio = new AudioContext(); ring(); } catch (_) { audio = null; }
    bell.setAttribute("aria-pressed", String(!!audio));
  });
  document.addEventListener("visibilitychange", () => { if (audio) document.hidden ? audio.suspend() : audio.resume(); });

  // --- the cart is Moosy's sack ---
  document.querySelectorAll('.nav a[href="/cart/"]').forEach((a) => {
    a.querySelector(".button-label").textContent = "Sack";
    a.querySelector("svg, i").replaceWith(el("span", "c-sack", `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3h8l-2 5c5 3 7 6 7 9 0 3-2 4-5 4H8c-3 0-5-1-5-4 0-3 2-6 7-9Z"/><path d="M9 8h6"/></svg>`));
  });
  document.querySelectorAll("#cart-title, .cart-panel h2").forEach((h) => (h.textContent = "Moosy's sack"));
  // The site redraws these itself, so swap its words back each time.
  const reword = (selector, from, to) => document.querySelectorAll(selector).forEach((box) => {
    const fix = () => { const n = box.firstElementChild || box; if (n.textContent.trim().startsWith(from)) n.textContent = to; };
    fix(); new MutationObserver(fix).observe(box, { childList: true });
  });
  reword("[data-inline-cart], [data-modal-cart]", "Cart is empty.", "Sack's empty. Awkward.");
  reword("[data-checkout-summary]", "Cart is empty.", "Sack's empty. Add something before checking out.");

  // --- chat ---
  $("#chat-title").textContent = "Talk to Moosy Claus";
  reword("[data-chat-log-page]", "Moosy: Hey, I’m Moosy.", "Moosy: Ho ho what do you want.");

  // --- fireplace, one stocking per department ---
  const STOCKINGS = [["Phones", "phones", "#c13b3f"], ["Donuts", "donuts", "#f0b429"], ["Flights", "airlines", "#4f9d78"], ["Plans", "cell-plans", "#f07d1f"]];
  const hearth = el("section", "c-hearth", `<div class="c-chimney"><div class="c-mantel"></div>
    <nav class="c-stockings" aria-label="Stockings">${STOCKINGS.map(([name, slug, color]) => `<a class="c-stocking" href="/shop/${slug}/">
      <svg viewBox="0 0 70 96" aria-hidden="true" stroke="#2b1d14" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">
        <path d="M13 20H47V56C50 62 63 61 65 73C66 85 57 91 46 91H34C20 91 13 83 13 70Z" fill="${color}"/>
        <path d="M50 62C46 70 48 82 54 90C62 88 66 82 65 73C63 63 55 63 50 62Z" fill="#fffaf0"/>
        <path d="M20 30V68C20 78 26 84 36 84H42" fill="none" stroke="#fffaf0" stroke-width="2" stroke-dasharray="4 4"/>
        <rect x="8" y="5" width="44" height="18" rx="6" fill="#fffaf0"/></svg><span>${name}</span></a>`).join("")}</nav>
    <div class="c-firebox"><svg viewBox="0 0 220 110" aria-hidden="true" stroke="#2b1d14" stroke-width="3" stroke-linejoin="round">
      <g class="c-flame"><path d="M58 98C40 70 62 58 62 34C78 44 82 56 82 62C88 48 86 26 106 8C108 32 128 38 130 60C136 54 138 46 138 38C158 58 178 74 160 98Z" fill="#f07d1f"/></g>
      <g class="c-flame c-flame-2"><path d="M80 98C70 80 86 74 88 58C98 64 98 70 100 74C104 62 104 50 114 40C116 58 134 66 134 80C138 86 138 92 134 98Z" fill="#f0b429" stroke="none"/></g>
      <g class="c-flame c-flame-3"><path d="M94 98C90 86 102 82 106 68C114 78 122 86 116 98Z" fill="#fffaf0" stroke="none"/></g>
      <rect x="42" y="92" width="136" height="15" rx="7" fill="#6b4226" transform="rotate(4 110 99)"/><rect x="42" y="92" width="136" height="15" rx="7" fill="#8a5a36" transform="rotate(-4 110 99)"/></svg></div></div>`,
    { "aria-label": "Fireplace" });
  if (winter.inner) winter.strip.before(hearth); else $(".footer").before(hearth);

  if (winter.inner) return; // the rest lives on the homepage

  // --- tree on the homepage card, standing on Moosy's name plate ---
  const plate = $(".hero-card-panel");
  const BULBS = [[84, 88], [118, 74], [134, 92], [68, 160], [98, 142], [126, 156], [152, 164], [44, 236], [76, 214], [108, 232], [140, 212], [172, 238]];
  const tree = el("button", "c-tree", `<svg viewBox="0 0 220 292" aria-hidden="true" stroke="#2b1d14" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">
    <rect x="95" y="246" width="30" height="44" fill="#6b4226"/>
    <path d="M110 122L208 246C188 260 168 244 150 255C132 264 122 248 110 257C98 248 86 264 70 255C52 244 32 260 12 246Z" fill="#2f6b50"/>
    <path d="M110 70L186 170C168 184 152 168 138 179C126 186 118 174 110 181C102 174 94 186 82 179C68 168 52 184 34 170Z" fill="#3c7d5e"/>
    <path d="M110 24L162 98C150 108 138 96 126 103C118 108 114 100 110 105C106 100 102 108 94 103C82 96 70 108 58 98Z" fill="#4f9d78"/>
    <path d="M110 44L74 94M110 96L56 166M110 150L36 240" fill="none" stroke="#fffaf0" stroke-width="2" stroke-dasharray="5 6" opacity=".55"/>
    <path class="c-star" d="M110 2L116 17L132 18L120 28L124 44L110 35L96 44L100 28L88 18L104 17Z"/>
    ${BULBS.map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="7" style="--c:${["#ff5a5f", "#ffd34d", "#7fd0ff", "#ffa24d"][i % 4]};--wait:${(i % 3) * -.8}s"/>`).join("")}</svg>`,
    { type: "button", "aria-label": "Christmas tree lights", "aria-pressed": "false" });
  tree.addEventListener("click", () => {
    const on = tree.getAttribute("aria-pressed") !== "true"; tree.setAttribute("aria-pressed", String(on));
    if (on) winter.toast("There goes the electric bill.");
  });

  // --- presents: he drops them mid-flight, they pile up on the plate, you open them ---
  const loot = deck(["Coal.", "A single donut.", "Socks. You're welcome.", "An OPhone O1. Used.", "Nothing. Budget cuts.", "A smaller present.", "Moose hair.",
    "An IOU from Moosy.", "Batteries. No toy.", "Somebody else's present. Awkward.", "Coal.", "The box was the present."]);
  // These two really go in the sack. The ids are in assets/moosify.js and catalog.js.
  const KEEP = { "A single donut.": "gift-donut", "An OPhone O1. Used.": "gift-ophone-o1" };
  // Opening one of these leaves a smaller present in its place: [what that one says, its size]
  const INSIDE = { "A smaller present.": ["An even smaller present.", .55], "An even smaller present.": ["Glitter. It's everywhere now.", .3] };
  // Coal gets worse every time, and he remembers until the tab closes.
  const COAL = ["Coal.", "More coal.", "Okay, seriously, stop clicking."];
  let coalCount = 0;
  try { coalCount = Number(sessionStorage.getItem("moosify-coal")) || 0; } catch {}
  function coal() {
    const line = COAL[Math.min(coalCount++, COAL.length - 1)];
    try { sessionStorage.setItem("moosify-coal", coalCount); } catch {}
    return line;
  }
  const PAPER = [["#c13b3f", "#fffaf0"], ["#4f9d78", "#f0b429"], ["#7fc4e8", "#c13b3f"], ["#f0b429", "#c13b3f"]];
  const paper = () => { const [box, bow] = PAPER[Math.floor(Math.random() * PAPER.length)]; return `<svg viewBox="0 0 48 50" aria-hidden="true" stroke="#2b1d14" stroke-width="2.5" stroke-linejoin="round">
    <rect x="6" y="22" width="36" height="26" fill="${box}"/><rect x="20" y="22" width="8" height="26" fill="${bow}"/>
    <g class="c-lid"><rect x="3" y="14" width="42" height="10" fill="${box}"/><rect x="20" y="14" width="8" height="10" fill="${bow}"/><path d="M24 14C10 14 8 2 16 3C21 4 24 10 24 14C24 10 27 4 32 3C40 2 38 14 24 14Z" fill="${bow}"/></g></svg>`; };
  const pile = el("div", "c-pile"), spots = [1, 15, 29, 43, 57, 71, 85].map((left) => ({ left, gift: null }));
  plate.append(tree, pile);

  function leave(spot, art, says, size = 1) {
    const gift = spot.gift = el("button", "c-gift", art, { type: "button", "aria-label": size < 1 ? "Open tiny present" : "Open present" });
    gift.style.left = spot.left + "%"; gift.style.setProperty("--size", size); pile.appendChild(gift);
    gift.addEventListener("click", () => {
      if (gift.classList.contains("c-open")) return;
      const got = says || loot(), inside = INSIDE[got];
      gift.classList.add("c-open");
      if (KEEP[got]) addToCart(KEEP[got]); // from assets/moosify.js
      winter.toast(got === "Coal." ? coal() : KEEP[got] ? `${got} It's in your sack.` : got);
      setTimeout(() => {
        const focused = document.activeElement === gift;
        gift.remove(); spot.gift = null;
        const smaller = inside && leave(spot, paper(), ...inside); if (smaller) smaller.classList.add("c-thud");
        if (focused) (smaller || pile.querySelector(".c-gift:not(.c-open):not(.c-air)") || tree).focus({ preventScroll: true });
      }, 700);
    });
    return gift;
  }
  [1, 5, 6].forEach((i) => leave(spots[i], paper()));

  function drop() {
    const sleigh = $(".w-sleigh"), free = spots.filter((s) => !s.gift);
    if (!sleigh || !free.length || document.hidden) return false;
    const from = sleigh.getBoundingClientRect(), ground = pile.getBoundingClientRect();
    if (from.bottom > ground.top - 30 || ground.top > innerHeight || ground.top < header.offsetHeight + 40) return false; // only from above, only where it can be seen landing
    const spot = free[Math.floor(Math.random() * free.length)], art = paper(), gift = leave(spot, art); gift.classList.add("c-air");
    const to = gift.getBoundingClientRect(), time = 1100, falling = el("div", "c-falling", art, { "aria-hidden": "true" });
    falling.style.cssText = `left:${from.x + 60}px;top:${from.y + 60}px;width:${to.width}px`;
    document.body.appendChild(falling);
    falling.animate([{ translate: "0 0" }, { translate: `${to.x - from.x - 60}px 0` }], { duration: time, fill: "forwards" });
    falling.animate([{ transform: "none" }, { transform: `translateY(${to.y - from.y - 60}px) rotate(${to.x < from.x ? -360 : 360}deg)` }], { duration: time, fill: "forwards", easing: "cubic-bezier(.5, 0, .9, .6)" });
    setTimeout(() => { falling.remove(); gift.classList.remove("c-air"); gift.classList.add("c-thud"); }, time);
    return true;
  }
  let rest = 1;
  setInterval(() => { if (rest-- <= 0 && drop()) rest = 3; }, 1000);

  // --- naughty or nice. Names stay on the page; the same name always gets the same verdict. ---
  const NAUGHTY = ["You know what you did.", "Ate the last donut. Said nothing.", "Left Moosy on read.", "Filled the sack, then walked away.", "Asked if he was a reindeer.", "Put the milk back empty.", "Never reads the instructions."];
  const NICE = ["Barely.", "Moosy checked twice. He's shocked.", "Don't ruin it.", "Probably a typo.", "This once."];
  const KNOWN = { moosy: ["NICE", "Obviously."], "moosy claus": ["NICE", "Wrote the list."], santa: ["NAUGHTY", "Stole Moosy's idea."], "santa claus": ["NAUGHTY", "Stole Moosy's idea."], rudolph: ["NAUGHTY", "Reindeer."],
    ishaan: ["NAUGHTY", "Ate his own donuts."], sapna: ["NAUGHTY", "You know what you did."], dhruva: ["NICE", "Moosy's favorite."], ritesh: ["NICE", "Moosy checked twice."] };
  function judge(name) {
    const key = name.toLowerCase(); if (Object.hasOwn(KNOWN, key)) return KNOWN[key];
    const who = key.match(/\b(ishaan|sapna|dhruva|ritesh)\b/); if (who) return KNOWN[who[1]]; // with a last name too
    if (key.includes("moosy")) return ["NICE", "Runs in the family."];
    let h = 7; for (const c of key) h = (h * 31 + c.codePointAt(0)) >>> 0;
    const naughty = h % 10 < 7, lines = naughty ? NAUGHTY : NICE;
    return [naughty ? "NAUGHTY" : "NICE", lines[(h >>> 4) % lines.length]];
  }
  const list = el("section", "section c-list", `<div class="c-judge"><h2 id="c-list-title" class="brand-font">Naughty or nice?</h2>
      <form><label class="field">Your name<input type="text" maxlength="24" required autocomplete="off" placeholder="Moosy already knows"></label><button class="button orange" type="submit">Judge me</button></form>
      <p class="c-why" role="status"></p></div>
    <ol class="c-names" aria-label="The list"></ol>`, { "aria-labelledby": "c-list-title" });
  const names = list.querySelector(".c-names"), why = list.querySelector(".c-why"), input = list.querySelector("input");
  const add = (name, verdict, fresh) => {
    const row = el("li", fresh ? "c-fresh" : "", "<span></span><strong></strong>"); row.firstChild.textContent = name; row.lastChild.textContent = verdict; row.lastChild.className = verdict === "NICE" ? "c-nice" : "c-naughty";
    names.prepend(row); while (names.children.length > 5) names.lastChild.remove();
  };
  [["Santa", "NAUGHTY"], ["Rudolph", "NAUGHTY"], ["Moosy", "NICE"]].forEach(([n, v]) => add(n, v));
  list.querySelector("form").addEventListener("submit", (e) => {
    e.preventDefault(); const name = input.value.trim().replace(/\s+/g, " "); if (!name) return;
    const [verdict, reason] = judge(name); add(name, verdict, true); why.textContent = `${name}: ${verdict.toLowerCase()}. ${reason}`; input.value = "";
  });
  $("#services").after(list);
})();
