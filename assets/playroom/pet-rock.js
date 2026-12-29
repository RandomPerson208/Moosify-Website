// Pet Rock
(function () {
  // ===== JOKES. Add lines to any list. =====
  const HELLO = "{name} is yours now. It wasn't asked.";
  const FEED = [ // one per donut. The pile falls on the last one, then it starts again.
    ["You gave it a donut. It's a hat now.", "Donut delivered. It didn't even look up."],
    ["Another donut. It hasn't touched the first one.", "Two donuts. It thinks you're nervous."],
    ["Three donuts. This is about you, isn't it?", "Three. It's never asked for one."],
    ["Four. It can't see you anymore. It's having a great day.", "Four donuts. Please talk to someone."],
    ["The tower fell. Only one of you is embarrassed.", "It all fell down. {name} saw it coming and said nothing."]
  ];
  const PET = [
    "That was its face.",
    "That was not its face.",
    "It tolerates you.",
    "It went cold. Colder.",
    "It has filed a complaint. Under a rock. It is the rock.",
    "You petted it for a full minute. It felt longer for {name}.",
    "Somewhere, a dog would have loved that."
  ];
  const WALK = [
    "You walked. It was carried. It's exhausted.",
    "It saw another rock and pretended not to know you.",
    "You went around the block. It is the block.",
    "A dog sniffed it. The dog apologized.",
    "Somebody said “nice rock.” You'll be hearing about this for years.",
    "It won the race. You weren't racing.",
    "You walked it past a gravel driveway. It asked you to cover its eyes."
  ];
  const TALK = [
    "It's four billion years old. That was the worst sentence it has heard.",
    "It's pretending to be a different rock.",
    "It's waiting for you to finish. You did finish.",
    "It's heard better from gravel.",
    "It's telling the other rocks you said that.",
    "No.",
    "It let the silence answer."
  ];
  // Somebody who sounds sad only ever gets one of these, never the AI and never a mean one.
  const SAD = /\b(sad|lonely|alone|depressed|upset|scared|bully|bullied|bullying|cry|crying|cried|died|passed away|(bad|worst|terrible|horrible) day|hate my life|miss (you|him|her|them|my))\b|\b(nobody|no one|everyone|everybody) (likes|loves|hates) me\b|\bno friends\b/;
  const KIND = [
    "It rolled a tiny bit closer. It will deny this.",
    "It has been sitting right here the whole time. That was on purpose.",
    "It saved you a spot. It's next to it.",
    "It has nowhere to be. It cleared its whole schedule for this.",
    "It listened to all of it. It's on your side. It's a very heavy side."
  ];
  const TALK_ABOUT = [ // checked in order against what was typed
    [/\blove\b|\bcute\b|best friend/, ["It heard you. It needs some space.", "It knows. It wishes it didn't.", "It's flattered. That's a lie. It's a rock."]],
    [/\bsorry\b/, ["It keeps a list. You're most of it.", "It accepts. No it doesn't."]],
    [/\b(bye|goodbye|goodnight|good night)\b/, ["Finally.", "It's been waiting for that one."]],
    [/\bmoo+\b/, ["That's the smartest thing you've said."]],
    [/\brocks?\b|\bstone\b|\bpebble\b/, ["It prefers “boulder.” It's not a boulder.", "Don't call it that in front of people."]],
    [/\b(hi|hello|hey)\b/, ["It was here first. You're the one who's new.", "It saw you. It chose this."]],
    [/\?$/, ["It knows the answer. It won't be telling you.", "It thinks that's a stupid question. It's thinking it very loudly.", "Ask it again in a million years."]]
  ];
  const THINKING = ["It's thinking. This can take a million years.", "Hold on. It thinks slowly.", "It heard you. It's deciding whether it did."];
  const SAME_AGAIN = "You've done that four times. One of you is a rock. One of you has a problem.";
  const RARE = [ // about 1 in 40. The second word is what the drawing does.
    ["It blinked. IT BLINKED. Nobody is ever going to believe you.", "blink"],
    ["It moved one millimeter to the left. On purpose.", "scoot"],
    ["It smiled. It will deny this in court.", "smile"],
    ["It jumped. Then it looked at you like you jumped.", "hop"]
  ];
  const RARE_ODDS = 1 / 40;
  const BACK = [ // [gone at least this many minutes, what it says]. {time} is how long.
    [10080, "You were gone {time}. It had to look up who you are."],
    [1440, "You were gone {time}. It's been seeing another human. A quieter one."],
    [60, "You were gone {time}. It told everyone you moved away."],
    [2, "You were gone {time}. It just got the place how it likes it."],
    [0, "Back already. It was enjoying that."]
  ];
  const GONE = ["You released {name}.", "It has not moved. It's right there. It won't make eye contact."];
  // ===== END OF JOKES =====

  // Faces: how closed the eyes are (0 to 1), where it looks, how the brows sit, the mouth.
  const FACES = {
    "Stone cold": { lids: 0.36, look: [0, 0], brows: [0, 0], mouth: "M224 264H262" },
    Smug: { lids: 0.5, look: [6, 0], brows: [0, -9], mouth: "M222 266Q246 270 264 256" },
    Offended: { lids: 0.3, look: [0, -2], brows: [15, 0], mouth: "M224 268Q243 256 262 268" },
    Suspicious: { lids: 0.62, look: [-7, 0], brows: [8, 6], mouth: "M230 264H254" },
    "Tired of you": { lids: 0.74, look: [0, 5], brows: [-10, 4], mouth: "M224 266H262" },
    Mortified: { lids: 0.1, look: [8, -5], brows: [-12, -8], mouth: "M232 264Q243 258 254 264" }
  };
  const FACE_FOR = { feed: ["Smug", "Suspicious", "Mortified"], pet: ["Offended", "Mortified", "Stone cold"], walk: ["Tired of you", "Smug", "Mortified"], talk: ["Tired of you", "Suspicious", "Offended", "Stone cold"] };

  const { $, deck, art, donut, still, ask, serious, SERIOUS } = window.Playroom;
  const KEY = "moosify-pet-rock";
  const adopt = $("[data-adopt]"), life = $("[data-life]"), gone = $("[data-gone]"), sure = $("[data-sure]");
  const svg = $("[data-rock]"), body = $("[data-body]"), pile = $("[data-pile]"), leash = $("[data-leash]"), hills = $("[data-hills]");
  const deal = { pet: deck(PET), walk: deck(WALK), talk: deck(TALK), kind: deck(KIND), thinking: deck(THINKING), rare: deck(RARE), about: TALK_ABOUT.map(([, l]) => deck(l)), feed: FEED.map(deck), face: Object.fromEntries(Object.entries(FACE_FOR).map(([k, v]) => [k, deck(v)])) };
  let rock = null, last = "", streak = 0, turn = 0, timer; // turn: so a slow answer never lands on top of a newer one

  function load() {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY));
      if (!saved || typeof saved.name !== "string" || !saved.name.trim()) return null;
      const count = (n, max) => (Number.isInteger(n) && n >= 0 ? Math.min(n, max) : 0);
      return { name: saved.name.slice(0, 20), seen: Number(saved.seen) || Date.now(), donuts: count(saved.donuts, FEED.length - 1), moved: count(saved.moved, 1e6), mood: Object.hasOwn(FACES, saved.mood) ? saved.mood : "Stone cold" };
    } catch { return null; } // no storage: the rock lasts until the page closes
  }
  function save() {
    rock.seen = Date.now();
    try { localStorage.setItem(KEY, JSON.stringify(rock)); } catch {}
  }

  function face(name) {
    const { lids, look, brows: [tilt, lift], mouth } = FACES[name];
    svg.querySelectorAll("[data-lid]").forEach((lid) => lid.setAttribute("height", String(33 + 38 * lids)));
    svg.querySelector("[data-pupils]").setAttribute("transform", `translate(${look[0]} ${look[1]})`);
    svg.querySelector('[data-brow="l"]').setAttribute("transform", `translate(0 ${lift}) rotate(${tilt} 205 192)`);
    svg.querySelector('[data-brow="r"]').setAttribute("transform", `translate(0 ${lift / 3}) rotate(${-tilt} 281 192)`);
    svg.querySelector("[data-mouth]").setAttribute("d", mouth);
  }
  function drawPile() {
    pile.innerHTML = Array.from({ length: rock?.donuts || 0 }, (_, i) =>
      `<svg x="${206 + (i % 2 ? 9 : -5)}" y="${104 - i * 26}" width="62" height="62" viewBox="0 0 60 60">${donut(["#ff9ec4", "#7a4a2b", "#f0b429", "#7fc4e8"][i % 4]).replace(/^<svg[^>]*>|<\/svg>$/g, "")}</svg>`).join("");
  }
  const named = (line) => line.replaceAll("{name}", () => rock.name);
  const say = (line) => { $("[data-say]").textContent = named(line); };

  function draw(love = "0%") {
    face(rock.mood); drawPile();
    $("[data-name]").textContent = rock.name;
    $("[data-mood]").textContent = rock.mood;
    $("[data-love]").textContent = love;
    $("[data-moved]").textContent = String(rock.moved);
  }
  function show(panel) {
    for (const p of [adopt, life, gone]) p.hidden = p !== panel;
  }

  // What the drawing does for the rare ones. Less motion means it only changes its face.
  const move = (frames, duration) => { if (!still.matches) body.animate(frames, { duration, easing: "ease-in-out" }); };
  const RARE_MOVES = {
    blink: () => { svg.querySelectorAll("[data-lid]").forEach((lid) => lid.setAttribute("height", "71")); timer = setTimeout(() => face(rock.mood), 900); },
    scoot: () => move([{ transform: "none" }, { transform: "translateX(-14px)" }, { transform: "translateX(-14px)", offset: 0.8 }, { transform: "none" }], 2600),
    smile: () => { svg.querySelector("[data-mouth]").setAttribute("d", "M218 256Q243 284 268 256"); timer = setTimeout(() => face(rock.mood), 2400); },
    hop: () => move([{ transform: "none" }, { transform: "translateY(-46px)" }, { transform: "none" }], 520)
  };
  function react(kind) {
    if (kind === "walk") {
      leash.removeAttribute("hidden");
      if (!still.matches) hills.animate([{ transform: "none" }, { transform: "translateX(-440px)" }], { duration: 3200, easing: "ease-in-out" });
      timer = setTimeout(() => leash.setAttribute("hidden", ""), 3300);
    }
    if (kind === "pet") move([{ transform: "none" }, { transform: "translateY(3px)" }, { transform: "none" }], 420);
  }

  function act(kind, words = "") {
    clearTimeout(timer); leash.setAttribute("hidden", "");
    const mine = ++turn;
    streak = kind === last ? streak + 1 : 1; last = kind;
    if (kind === "talk" && serious(words)) {
      rock.mood = "Stone cold"; draw(); say(SERIOUS); save();
      return;
    }
    if (Math.random() < RARE_ODDS && !SAD.test(words.toLowerCase())) {
      const [line, trick] = deal.rare();
      rock.moved += 1; draw("1%"); say(line); RARE_MOVES[trick](); save();
      return;
    }
    rock.mood = deal.face[kind]();
    let line;
    if (kind === "feed") {
      line = deal.feed[rock.donuts]();
      rock.donuts = (rock.donuts + 1) % FEED.length;
    } else if (kind === "talk") {
      const said = words.toLowerCase();
      if (SAD.test(said)) line = deal.kind();
      else {
        const about = TALK_ABOUT.findIndex(([pattern]) => pattern.test(said));
        const written = about < 0 ? deal.talk() : deal.about[about]();
        line = deal.thinking();
        ask({ game: "pet-rock", words, mood: rock.mood, donuts: rock.donuts }).then((answer) => { if (mine === turn) say(answer?.text || written); });
      }
    } else {
      line = streak === 4 ? SAME_AGAIN : deal[kind]();
    }
    draw(); say(line); react(kind); save();
  }

  function howLong(minutes) {
    const [n, unit] = minutes >= 1440 ? [minutes / 1440, "day"] : minutes >= 60 ? [minutes / 60, "hour"] : [minutes, "minute"];
    return `${Math.floor(n)} ${unit}${Math.floor(n) === 1 ? "" : "s"}`;
  }

  adopt.addEventListener("submit", (event) => {
    event.preventDefault();
    const name = adopt.querySelector("input").value.trim().replace(/\s+/g, " ");
    if (!name) return;
    rock = { name, seen: Date.now(), donuts: 0, moved: 0, mood: "Stone cold" };
    show(life); draw(); say(HELLO); save();
    life.querySelector("[data-do]").focus({ preventScroll: true });
  });
  life.querySelectorAll("[data-do]").forEach((button) => button.addEventListener("click", () => act(button.dataset.do)));
  $("[data-talk]").addEventListener("submit", (event) => {
    event.preventDefault();
    const words = event.currentTarget.querySelector("input");
    if (words.value.trim()) act("talk", words.value.trim());
    words.value = "";
  });
  $("[data-release]").addEventListener("click", () => {
    $("[data-sure-name]").textContent = `Release ${rock.name}?`;
    sure.returnValue = "";
    sure.showModal();
  });
  sure.addEventListener("close", () => {
    if (sure.returnValue !== "yes") return;
    turn++;
    clearTimeout(timer); leash.setAttribute("hidden", "");
    try { localStorage.removeItem(KEY); } catch {}
    $("[data-gone-name]").textContent = named(GONE[0]);
    $("[data-gone-say]").textContent = named(GONE[1]);
    rock = null; last = ""; face("Suspicious"); drawPile(); show(gone);
    $("[data-gone-name]").focus({ preventScroll: true });
  });
  $("[data-again]").addEventListener("click", () => {
    adopt.reset(); face("Stone cold"); show(adopt);
    adopt.querySelector("input").focus();
  });

  rock = load();
  if (rock) {
    const minutes = Math.max(0, (Date.now() - rock.seen) / 60000);
    show(life); draw();
    say(BACK.find(([least]) => minutes >= least)[1].replace("{time}", howLong(minutes)));
    save();
  } else {
    face("Stone cold"); show(adopt);
  }
})();
