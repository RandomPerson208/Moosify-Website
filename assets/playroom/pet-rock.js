// Pet Rock
(function () {
  // ===== JOKES. Add lines to any list. =====
  // The rock has a huge ego and a ridiculous secret life. It likes its owner. It is never cold, bored or mean to them.
  const HELLO = "{name} has agreed to live with you. It has demands.";
  const FEED = [ // one per donut. The pile falls on the last one, then it starts again.
    ["You gave it a donut. It's a hat now. It has never felt so powerful.", "It's wearing the donut. It wants to know if it looks rich."],
    ["Two hats. It's a king now. You may bow.", "Second donut. It has a hat collection. You're the supplier."],
    ["Three donuts. It can see Canada.", "Three. It's taller than a goose and it wants that written down."],
    ["Four. It can't see a thing. It says this is its best look.", "Four donuts. A pilot just waved at it."],
    ["The tower fell. {name} says that was a stunt. Ten out of ten.", "It all came down. It wants to go again."]
  ];
  const PET = [
    "That was its face. It says do it again.",
    "That was not its face. You're family now.",
    "It purred. That was a truck. It's taking credit.",
    "It loves that. Its lawyer says it doesn't.",
    "You found the good spot. If it had a leg, that leg would be going crazy.",
    "You've been promoted to Head of Petting. There's a hat.",
    "It's telling the furniture you're a professional."
  ];
  const WALK = [
    "You walked. It steered.",
    "It saw another rock and introduced you as its driver.",
    "A dog sniffed it. Their band starts on Monday.",
    "Somebody said “nice rock.” It signed their shoe.",
    "It won the race. Nobody was racing. It wants a trophy.",
    "You passed a gravel driveway. It knows everybody there. That took an hour.",
    "It asked to go faster. You're both banned from the park now."
  ];
  const TALK = [
    "It says you should run for mayor. It'll handle the speeches.",
    "It's writing that down. It has no hands. Give it a minute.",
    "It told one bird. Now all the birds know.",
    "It wants that on a T-shirt.",
    "It's four billion years old and that's in its top five.",
    "It has a plan about that. The plan needs nine donuts.",
    "It agrees. It's already told the lamp."
  ];
  // Somebody who sounds sad only ever gets one of these, never the AI and never a mean one.
  const SAD = /\b(sad|lonely|alone|depressed|upset|scared|mad|angry|bully|bullied|bullying|cry|crying|cried|died|passed away|ran away|run away|in the hospital|is (really |very |so )?sick|(bad|worst|terrible|horrible) day|hate my life|miss (you|him|her|them|my))\b|\b(nobody|no one|everyone|everybody) ((likes|loves|hates) me|came|showed up)\b|\bno friends\b/;
  const KIND = [
    "It rolled a tiny bit closer. It will deny this.",
    "It has been sitting right here the whole time. That was on purpose.",
    "It saved you a spot. It's next to it.",
    "It has nowhere to be. It cleared its whole schedule for this.",
    "It listened to all of it. It's on your side. It's a very heavy side."
  ];
  const TALK_ABOUT = [ // checked in order against what was typed
    [/\blove\b|\bcute\b|best friend/, ["It loves you too. It practiced on the wall first.", "It knows. It had shirts made.", "It's blushing. Rocks do that on the inside."]],
    [/\bsorry\b/, ["Already forgotten. It has the memory of a rock.", "It forgave you last week. It had a feeling."]],
    [/\b(bye|goodbye|goodnight|good night)\b/, ["It'll be right here. The party's at nine.", "See you soon. It's borrowing your bike."]],
    [/\bmoo+\b/, ["That's the smartest thing anybody has said all day."]],
    [/\brocks?\b|\bstone\b|\bpebble\b/, ["It prefers “boulder.” Everybody just lets it have this.", "It says “celebrity” is also fine."]],
    [/\b(hi|hello|hey)\b/, ["It's been practicing its wave. It has no arms. It went great.", "It saw you come in and told the lamp “that's my human.”"]],
    [/\?$/, ["It knows the answer. It'll trade you for a donut.", "Yes. No. It wants to see what happens.", "It asked a pigeon. The pigeon said yes."]]
  ];
  const THINKING = ["It's thinking. This can take a million years.", "Hold on. It's checking with its lawyer.", "It heard you. It's getting its fancy voice ready."];
  const SAME_AGAIN = "That's four in a row. It's a holiday now. You get the day off.";
  const RARE = [ // about 1 in 40. The second word is what the drawing does.
    ["It blinked. IT BLINKED. Tell everybody.", "blink"],
    ["It moved one millimeter to the left. The crowd went wild. You're the crowd.", "scoot"],
    ["It winked. You two are in on something now. It won't say what.", "wink"],
    ["It jumped. It's acting like that was normal.", "hop"]
  ];
  const RARE_ODDS = 1 / 40;
  const BACK = [ // [gone at least this many minutes, what it says]. {time} is how long.
    [10080, "You were gone {time}. It ran for mayor. It came second to a duck."],
    [1440, "You were gone {time}. It started a business. You're the vice president."],
    [60, "You were gone {time}. It learned the drums. Your neighbors have questions."],
    [2, "You were gone {time}. It says nothing happened. The couch is upside down."],
    [0, "You're back. It was just telling the lamp about you."]
  ];
  const GONE = ["You released {name}.", "It has not moved. It says it's exploring."];
  // ===== END OF JOKES =====

  // Faces: how closed the eyes are (0 to 1), where it looks, how the brows sit, the mouth.
  const FACES = {
    "In charge": { lids: 0.3, look: [0, 0], brows: [6, -2], mouth: "M222 261Q243 271 264 261" },
    Smug: { lids: 0.5, look: [6, 0], brows: [0, -9], mouth: "M222 266Q246 270 264 256" },
    Hyped: { lids: 0, look: [0, -2], brows: [-10, -9], mouth: "M216 256Q243 288 270 256" },
    Plotting: { lids: 0.55, look: [7, 1], brows: [14, 2], mouth: "M220 264Q250 276 268 254" },
    Suspicious: { lids: 0.62, look: [-7, 0], brows: [8, 6], mouth: "M230 264H254" },
    Famous: { lids: 0.42, look: [0, -4], brows: [-4, -8], mouth: "M218 258Q243 278 268 258" },
    Listening: { lids: 0.15, look: [0, 2], brows: [-8, -3], mouth: "M230 262Q243 269 256 262" }
  };
  const FACE_FOR = { feed: ["Smug", "Hyped", "Famous"], pet: ["Hyped", "Smug", "Famous"], walk: ["Famous", "Hyped", "In charge"], talk: ["Plotting", "Suspicious", "Hyped", "In charge", "Famous"] };
  const LOVE = { feed: 9, pet: 6, walk: 7, talk: 5 }; // percent it likes you more each time. It does not stop at 100.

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
      return { name: saved.name.slice(0, 20), seen: Number(saved.seen) || Date.now(), donuts: count(saved.donuts, FEED.length - 1), moved: count(saved.moved, 1e6), mood: Object.hasOwn(FACES, saved.mood) ? saved.mood : "In charge", love: count(saved.love, 1e6) || 40 };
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

  function draw() {
    face(rock.mood); drawPile();
    $("[data-name]").textContent = rock.name;
    $("[data-mood]").textContent = rock.mood;
    $("[data-love]").textContent = `${rock.love.toLocaleString()}%`;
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
    wink: () => { face("Famous"); svg.querySelector("[data-lid]").setAttribute("height", "71"); timer = setTimeout(() => face(rock.mood), 1600); },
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
      rock.mood = "Listening"; draw(); say(SERIOUS); save();
      return;
    }
    rock.love += LOVE[kind];
    if (Math.random() < RARE_ODDS && !SAD.test(words.toLowerCase())) {
      const [line, trick] = deal.rare();
      rock.moved += 1; draw(); say(line); RARE_MOVES[trick](); save();
      return;
    }
    rock.mood = deal.face[kind]();
    let line;
    if (kind === "feed") {
      line = deal.feed[rock.donuts]();
      rock.donuts = (rock.donuts + 1) % FEED.length;
    } else if (kind === "talk") {
      const said = words.toLowerCase();
      if (SAD.test(said)) { rock.mood = "Listening"; line = deal.kind(); }
      else {
        const about = TALK_ABOUT.findIndex(([pattern]) => pattern.test(said));
        const written = about < 0 ? deal.talk() : deal.about[about]();
        line = deal.thinking();
        ask({ game: "pet-rock", words, mood: rock.mood }).then((answer) => { if (mine === turn) say(answer?.text || written); });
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
    rock = { name, seen: Date.now(), donuts: 0, moved: 0, love: 40, mood: "In charge" };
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
    adopt.reset(); face("In charge"); show(adopt);
    adopt.querySelector("input").focus();
  });

  rock = load();
  if (rock) {
    const minutes = Math.max(0, (Date.now() - rock.seen) / 60000);
    show(life); draw();
    say(BACK.find(([least]) => minutes >= least)[1].replace("{time}", howLong(minutes)));
    save();
  } else {
    face("In charge"); show(adopt);
  }
})();
