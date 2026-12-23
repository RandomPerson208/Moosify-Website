// Moosify winter theme: snow, icicles and six easter eggs. Loaded by every page Dec 1 – Jan 25.
(function () {
  const $ = (s) => document.querySelector(s);
  const header = $(".site-header"), hero = $(".hero"), home = $('[data-view="home"]');
  let card = $(".hero-card"), moose = $(".hero-moose");
  if (!card || !moose) return;

  // Moosy in his sleigh
  const RIDE = `<div class="w-ride"><img src="/moosy-ceo-cutout.png" alt="">
    <svg viewBox="0 0 180 72" aria-hidden="true" fill="none" stroke="#2b1d14" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
      <path d="M48 48v16M112 48v16" stroke-width="5"/>
      <path d="M14 64H146C168 64 174 46 162 40" stroke-width="7"/><path d="M14 64H146C168 64 174 46 162 40" stroke="#f0b429" stroke-width="3"/>
      <path d="M12 6C24 2 32 10 36 20H112C130 20 132 4 148 4C162 4 164 20 152 20C148 20 146 16 149 13C140 14 142 50 118 50H42C22 50 18 28 12 6Z" fill="#c13b3f"/>
      <path d="M38 29H116" stroke="#fbf3e4" stroke-dasharray="5 5" stroke-width="2"/>
    </svg></div>`;

  // Every page but home hides the hero, so those get a slim band with the same scene.
  const inner = home.hidden;
  if (inner) {
    card = document.createElement("div"); card.className = "w-band";
    moose = document.createElement("div"); moose.className = "w-band-moose";
    moose.innerHTML = RIDE;
    card.appendChild(moose); $("main").prepend(card);
  }

  // --- scene ---
  const cv = document.createElement("canvas"); cv.className = "w-snow"; card.prepend(cv);
  const hill = document.createElement("div"); hill.className = "w-hill"; card.prepend(hill);
  const moon = document.createElement("div"); moon.className = "w-moon"; card.appendChild(moon);

  const strip = document.createElement("div"); strip.className = "w-strip";
  const msgs = ["❄ FREE SHIPPING OVER $50", "❄ OPHONE O6 BACK IN STOCK", "❄ MOOSY IS NOT A REINDEER", "❄ ORDER BEFORE MOOSY CLAUS LEAVES TOWN"];
  strip.innerHTML = '<div class="w-track">' + Array(4).fill(msgs.map((m) => `<span>${m}</span>`).join("")).join("") + "</div>";
  if (inner) $(".footer").before(strip); else hero.after(strip);

  // --- snow ---
  const cx = cv.getContext("2d"); let W, H, wind = 0, speed = 1;
  const size = () => { W = cv.width = card.clientWidth; H = cv.height = card.clientHeight; };
  size(); addEventListener("resize", size);
  const flakes = Array.from({ length: 120 }, () => ({ x: Math.random() * W, y: Math.random() * 700, r: Math.random() * 2.4 + .6, s: Math.random() * .7 + .35, d: Math.random() * 6 }));
  card.addEventListener("mousemove", (e) => { const r = card.getBoundingClientRect(); wind = ((e.clientX - r.left) / r.width - .5) * 1.4; });
  card.addEventListener("mouseleave", () => (wind = 0));
  (function tick() {
    cx.clearRect(0, 0, W, H); cx.fillStyle = "#fff";
    for (const f of flakes) {
      f.y += f.s * speed; f.d += .012; f.x += Math.sin(f.d) * .35 + wind * speed;
      if (f.y > H) { f.y = -4; f.x = Math.random() * W; } if (f.x > W) f.x -= W; if (f.x < 0) f.x += W;
      cx.globalAlpha = .5 + f.r / 5; cx.beginPath(); cx.arc(f.x, f.y, f.r, 0, 7); cx.fill();
    }
    requestAnimationFrame(tick);
  })();

  // --- egg tracking ---
  const toastEl = document.createElement("div"); toastEl.className = "w-toast"; document.body.appendChild(toastEl);
  const badge = document.createElement("div"); badge.className = "w-eggs"; document.body.appendChild(badge);
  const found = new Set(), TOTAL = 6; let tt;
  function toast(m) { toastEl.textContent = m; toastEl.classList.add("show"); clearTimeout(tt); tt = setTimeout(() => toastEl.classList.remove("show"), 2600); }
  function egg(id, msg) {
    toast(msg); if (found.has(id)) return; found.add(id);
    badge.style.display = "block"; badge.textContent = `❄ ${found.size}/${TOTAL}`;
    if (found.size === TOTAL) setTimeout(() => toast("All six. Code: SNOWMOOSE"), 2800);
  }
  function burst(x, y, n) {
    for (let i = 0; i < n; i++) {
      const b = document.createElement("div"); b.className = "w-burst"; b.style.left = x + "px"; b.style.top = y + "px"; document.body.appendChild(b);
      const a = Math.random() * 6.3, d = 60 + Math.random() * 120;
      b.animate([{ transform: "translate(0,0)", opacity: 1 }, { transform: `translate(${Math.cos(a) * d}px,${Math.sin(a) * d + 60}px)`, opacity: 0 }], { duration: 900, easing: "ease-out" }).onfinish = () => b.remove();
    }
  }

  // 1. boop Moosy 5x → sneeze
  let boops = 0;
  moose.addEventListener("click", (e) => {
    moose.classList.remove("w-bounce"); void moose.offsetWidth; moose.classList.add("w-bounce");
    if (++boops === 5) { boops = 0; burst(e.clientX, e.clientY, 40); egg("sneeze", "Achoo. Bless you, Moosy."); }
  });

  // 2–4. keyboard: Konami → aurora, "moo", "sleigh"
  const K = ["ArrowUp", "ArrowUp", "ArrowDown", "ArrowDown", "ArrowLeft", "ArrowRight", "ArrowLeft", "ArrowRight", "b", "a"];
  let ki = 0, typed = "";
  addEventListener("keydown", (e) => {
    if (/input|textarea/i.test(e.target.tagName)) return;
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    ki = key === K[ki] ? ki + 1 : key === K[0] ? 1 : 0;
    if (ki === K.length) { ki = 0; card.classList.toggle("w-aurora"); egg("aurora", "Northern lights: on."); }
    if (key.length !== 1) return;
    typed = (typed + key).slice(-10);
    if (typed.endsWith("moo")) { moo(); egg("moo", "MOOOOO."); }
    if (typed.endsWith("sleigh")) { launch(); egg("sleigh", "Not a reindeer. Still delivering."); }
  });
  // Only ever one Moosy: inner pages speed up the sleigh he's in, home swaps the big Moosy for a sleigh until it's gone by.
  let landing;
  function launch() {
    if (inner) {
      const glide = moose.getAnimations().find((a) => a.animationName === "w-glide");
      if (!glide) return; // parked: visitor turned animations off
      clearTimeout(landing); moose.classList.remove("w-bounce"); moose.classList.add("w-launch"); glide.updatePlaybackRate(4);
      landing = setTimeout(() => { moose.classList.remove("w-launch"); glide.updatePlaybackRate(1); }, 4000);
      return;
    }
    if ($(".w-sleigh")) return;
    const sleigh = document.createElement("div"); sleigh.className = "w-sleigh"; sleigh.innerHTML = RIDE;
    moose.classList.add("w-away"); card.appendChild(sleigh);
    sleigh.addEventListener("animationend", () => { sleigh.remove(); moose.classList.remove("w-away"); });
  }
  function moo() {
    try {
      const a = new AudioContext(), o = a.createOscillator(), f = a.createBiquadFilter(), g = a.createGain(), t = a.currentTime;
      o.type = "sawtooth"; f.type = "lowpass"; f.frequency.value = 700;
      o.frequency.setValueAtTime(150, t); o.frequency.linearRampToValueAtTime(100, t + 1.1);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.25, t + .15); g.gain.linearRampToValueAtTime(0, t + 1.2);
      o.connect(f).connect(g).connect(a.destination); o.start(); o.stop(t + 1.3);
    } catch (_) {}
  }

  // 5. hold the moon → blizzard (a quick click gets a joke)
  let hold, held = false;
  moon.addEventListener("pointerdown", () => {
    held = false;
    hold = setTimeout(() => {
      held = true; speed = 5; document.documentElement.classList.add("w-blizzard"); egg("blizzard", "Blizzard!");
      setTimeout(() => { speed = 1; document.documentElement.classList.remove("w-blizzard"); }, 4000);
    }, 1200);
  });
  ["pointerup", "pointerleave"].forEach((t) => moon.addEventListener(t, () => clearTimeout(hold)));
  moon.addEventListener("click", () => { if (!held) toast("It’s cheese. Hold it."); });

  // 6. knock down every icicle
  if (header) {
    const row = document.createElement("div"); row.className = "w-icicles"; let left = 14;
    for (let i = 0; i < 14; i++) {
      const d = document.createElement("div"); d.className = "w-icicle";
      d.addEventListener("click", () => { if (d.classList.contains("fall")) return; d.classList.add("fall"); if (--left === 0) egg("icicles", "Gutters cleared."); });
      row.appendChild(d);
    }
    header.appendChild(row);
  }
})();
