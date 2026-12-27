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
  const msgs = ["❄ FREE SHIPPING OVER $50", "❄ OPHONE O6 BACK IN STOCK", "❄ MOOSY IS NOT A REINDEER"];
  const banner = (extra) => { strip.innerHTML = '<div class="w-track">' + Array(4).fill([...msgs, ...extra].map((m) => `<span>${m}</span>`).join("")).join("") + "</div>"; };
  banner([]);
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
  window.moosifyWinter = { card, inner, strip, banner, toast }; // for layers on top, like christmas/
  function egg(id, msg) {
    toast(msg); if (found.has(id)) return; found.add(id);
    badge.style.display = "block"; badge.textContent = `❄ ${found.size}/${TOTAL}`;
    if (found.size === TOTAL) setTimeout(() => toast("All six. Now type SNOWMOOSE."), 2800);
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
  const K = ["ArrowUp", "ArrowUp", "ArrowDown", "ArrowDown", "ArrowLeft", "ArrowRight", "ArrowLeft", "ArrowRight", "b", "a"].join();
  let keys = [], typed = "";
  addEventListener("keydown", (e) => {
    if (/input|textarea/i.test(e.target.tagName)) return;
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    // only the last ten presses count, so an extra Up, a held key or Shift+B doesn't spoil it
    if (!e.repeat && key !== "Shift" && key !== "CapsLock") {
      keys = [...keys, key].slice(-10);
      if (keys.join() === K) {
        egg("aurora", `Northern lights: ${card.classList.toggle("w-aurora") ? "on" : "off"}.`);
        // the Down presses scroll the lights away; wait for that to finish, then bring them back
        setTimeout(() => card.scrollIntoView({ block: "center", behavior: still.matches ? "auto" : "smooth" }), 300);
      }
    }
    if (key.length !== 1) return;
    typed = (typed + key).slice(-10);
    if (typed.endsWith("moo") && !typed.endsWith("snowmoo")) { moo(); egg("moo", "MOOOOO."); }
    if (typed.endsWith("sleigh")) { launch(); egg("sleigh", "Not a reindeer. Still delivering."); }
    if (typed.endsWith("snowmoose")) snowMoose();
  });

  // The prize for all six: every Moosy turns to snow, on every page, until the code is typed again.
  const root = document.documentElement, SNOW = "moosify-snowmoose";
  try { if (localStorage.getItem(SNOW)) root.classList.add("w-snowmoose"); } catch (_) {}
  function snowMoose() {
    const on = root.classList.toggle("w-snowmoose");
    try { if (on) localStorage.setItem(SNOW, "1"); else localStorage.removeItem(SNOW); } catch (_) {}
    burst(innerWidth / 2, innerHeight / 2, 60); toast(on ? "Snow Moosy. Don't lick him." : "He thawed.");
  }

  // Only ever one Moosy: inner pages speed up the sleigh he's in, home swaps the big Moosy for a sleigh until he lands.
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  let landing, land = null, flight = [], off = true;
  function launch() {
    clearTimeout(landing);
    if (inner) {
      const glide = moose.getAnimations().find((a) => a.animationName === "w-glide");
      if (!glide) return; // parked: visitor turned animations off
      moose.classList.remove("w-bounce"); moose.classList.add("w-launch"); glide.updatePlaybackRate(4);
      landing = setTimeout(() => { moose.classList.remove("w-launch"); glide.updatePlaybackRate(1); }, 4000);
      return;
    }
    if (still.matches) return;
    if (land) { // already up: a burst of speed
      const rate = (r) => flight.forEach((a) => a.updatePlaybackRate(r));
      rate(3); landing = setTimeout(() => rate(1), 2500);
      return;
    }
    const sleigh = document.createElement("div"); sleigh.className = "w-sleigh"; sleigh.setAttribute("aria-hidden", "true");
    sleigh.innerHTML = `<div class="w-say">Me a crazy moose!</div><div class="w-turn">${RIDE}</div>`;
    const m = moose.getBoundingClientRect(), seen = m.bottom > 0 && m.top < innerHeight;
    const spot = seen ? [m.x + m.width / 2 - 85, m.y + m.height / 2 - 56] : [innerWidth * .3, innerHeight / 2];
    moose.classList.add("w-away"); document.body.appendChild(sleigh);

    // One lap of the screen: up, along the top, down the left, along the bottom, up the right, through the middle, back where he began.
    // It ends climbing and starts climbing, so the browser can repeat it forever without a visible join.
    const course = () => {
      const L = 10, R = innerWidth - 190, T = 120, B = innerHeight - 130, X = (L + R) / 2, Y = (T + B) / 2;
      const x = Math.max(L, Math.min(R, spot[0])), y = Math.max(T, Math.min(B, spot[1]));
      const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      path.setAttribute("d", `M${x},${y} C${x},${T} ${R},${T} ${X},${T} S${L},${T} ${L},${Y} S${L},${B} ${X},${B} S${R},${B} ${R},${Y} S${R},${T} ${X},${Y} S${x},${y + 60} ${x},${y}`);
      const N = 120, len = path.getTotalLength(), at = Array.from({ length: N + 1 }, (_, i) => path.getPointAtLength(len * i / N)), move = [], turn = [];
      let way = Math.sign(x - X) || 1; // he comes home from the middle, so start the lap facing the same way
      at.forEach((p, i) => {
        const k = Math.min(i, N - 1), dx = at[k + 1].x - at[k].x, dy = at[k + 1].y - at[k].y;
        if (Math.abs(dx) > Math.abs(dy) * .4) way = Math.sign(dx); // sleigh faces where it's going
        const tilt = Math.max(-35, Math.min(35, Math.atan2(dy, Math.abs(dx)) * 57.3)), flip = 360 * Math.max(0, Math.min(1, (i / N - .42) / .12));
        move.push({ transform: `translate(${p.x}px, ${p.y}px)` });
        turn.push({ transform: `scaleX(${way}) rotate(${tilt - flip}deg)` });
      });
      return [move, turn];
    };
    const time = { duration: 9000, iterations: off ? 1 : Infinity }, [move, turn] = course();
    flight = [sleigh.animate(move, time), sleigh.lastChild.animate(turn, time)];
    const refit = () => course().forEach((frames, i) => flight[i].effect.setKeyframes(frames)); // window changed size mid-flight
    addEventListener("resize", refit);
    land = () => {
      land = null; clearTimeout(landing); removeEventListener("resize", refit);
      flight.forEach((a) => a.cancel()); flight = []; sleigh.remove(); moose.classList.remove("w-away");
    };
    flight[0].onfinish = () => land && land();
  }

  // Home: he takes off by himself and keeps flying until he's paused or you go to another page.
  // The button stops him mid-air, is remembered, and follows you down the page. No flights at all if the device asks for less motion.
  if (!inner && !still.matches) {
    const KEY = "moosify-sleigh", btn = document.createElement("button");
    let next; off = false; try { off = localStorage.getItem(KEY) === "off"; } catch (_) {}
    const stop = () => { clearTimeout(next); if (land) land(); };
    const plan = (ms) => {
      clearTimeout(next);
      next = setTimeout(() => {
        if (off || home.hidden || still.matches) return;
        if (land) flight.forEach((a) => a.effect.updateTiming({ iterations: Infinity })); else launch();
      }, ms);
    };
    const label = () => { btn.textContent = off ? "Start sleigh" : "Pause sleigh"; };
    btn.type = "button"; btn.className = "w-pause"; label(); card.appendChild(btn);
    btn.addEventListener("click", () => {
      off = !off; label(); try { localStorage.setItem(KEY, off ? "off" : "on"); } catch (_) {}
      if (off) stop(); else plan(300);
    });
    still.addEventListener("change", () => { if (still.matches) stop(); else plan(300); });
    new MutationObserver(() => { if (home.hidden) stop(); else plan(300); }).observe(home, { attributes: true, attributeFilter: ["hidden"] });
    // the moon sits level with the button, so once it scrolls away the button moves to the corner of the screen
    new IntersectionObserver(([e]) => btn.classList.toggle("w-dock", e.intersectionRatio < .6), { threshold: .6, rootMargin: `-${header.offsetHeight}px 0px 0px` }).observe(moon);
    plan(2500);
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
