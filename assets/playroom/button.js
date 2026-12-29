// Button of Regret
(function () {
  // ===== JOKES. One line per press, in order: [what the button says next, what the page says, what happens]. =====
  // Change the words freely. "What happens" has to be a name from EFFECTS below, or left out.
  const PRESSES = [
    ["Don't do that again", "That was the free one."],
    ["I said don't", "There's a sign now.", "sign"],
    ["Wow", "The button felt that.", "sulk"],
    ["Is this fun?", "This used to be a nice page.", "disappointed"],
    ["Stop", "The floor was level before you got here.", "tilt"],
    ["Don't look now", "A goose has arrived. It didn't say why.", "goose"],
    ["Shhh", "The browser tab knows too.", "tab"],
    ["I'm shrinking", "You did this.", "small"],
    ["Can't catch me", "It's scared of you now.", "dodge"],
    ["Missed me", "You're chasing a button. In front of a goose.", "dodgeMore"],
    ["Fine. I'm tired", "It can't run anymore. Happy?", "dodgeStop"],
    ["Read that", "Moosify Legal sent something.", "memo"],
    ["Oh no", "Moosy came to see what the noise was.", "moosy"],
    ["Look at him", "He's not angry. He's disappointed.", "frown"],
    ["Moo", "Moo moo. Moo moo moo moo.", "moo"],
    ["MOO", "Moo moo moo MOO. Moo.", "mooMore"],
    ["Which one am I?", "Two of these buttons hate you. The third one also hates you.", "decoys"],
    ["Lucky guess", "The other two were interns. They quit.", "decoysGone"],
    ["Turn around", "The words can't look at you.", "mirror"],
    ["You don't know me", "The button is in disguise.", "disguise"],
    ["It was me", "Everybody knew.", "unmask"],
    ["Rude", "Moosify Legal sent another one.", "invoice"],
    ["It's getting cold", "The sun left. It asked us not to tell you.", "night"],
    ["Look up", "It's raining donuts. Nobody ordered donuts.", "donuts"],
    ["Halfway", "Twenty-five presses. You could have learned the trumpet.", "progress"],
    ["Don't eat those", "The donuts are from 2009.", "stale"],
    ["He made a call", "The goose has a friend.", "goose2"],
    ["Upside down", "The button is upside down. That's on you.", "flip"],
    ["I tried to fix it", "It tried to fix the floor. It's worse.", "tiltMore"],
    ["He quit", "Moosy has resigned. He took the stapler.", "resign"],
    ["New boss", "The goose runs Moosify now.", "crown"],
    ["HONK", "All meetings are honking now.", "honk"],
    ["I'M BIG NOW", "It wants to speak to you.", "huge"],
    ["TOO BIG", "It broke the page. You broke the page.", "cracks"],
    ["Brrr", "It's shivering. You can stop whenever you like.", "shiver"],
    ["I give up", "The button is lying down.", "flat"],
    ["...", "Nothing happened. That was the worst one."],
    ["...", "Nothing again. It's doing this on purpose."],
    ["Uh oh", "You're on trial. The jury is geese.", "jury"],
    ["Guilty", "They took four seconds. Three were for snacks.", "guilty"],
    ["It's over", "The color moved out. It's staying with Moosy.", "gray"],
    ["Say sorry", "You didn't, did you.", "sorry"],
    ["Too late", "The page is trying to leave without you.", "slide"],
    ["Six left", "You could walk away. People would respect that."],
    ["Five", "Nobody would respect that. But you could."],
    ["Four", "The geese are holding hands. Geese don't have hands.", "hands"],
    ["Three", "Somewhere a donut is crying."],
    ["One", "We skipped two. Two was scared."],
    ["Please", "Everybody left. It's just you and the button.", "empty"],
    ["", "", "ending"]
  ];
  const WRONG_BUTTON = ["That was Greg. Greg has a family.", "Wrong one. It's telling its mom."];
  const MEMO = ["From: Moosify Legal", "Stop. That's the whole memo. Stop."];
  const INVOICE = ["Invoice: Moosify Legal", "22 presses at one donut each. Plus feelings. You owe 9,000 donuts."];
  const GUILTY = ["Verdict: Geese v. You", "Guilty of pressing. Also guilty of whatever's next."];
  const SORRY = ["Apology form", "I, the presser, am sorry for: everything. Signed: (blank, of course)"];
  const NO_DODGE = "It would run, but you asked for less motion. It's running on the inside.";
  const STOPPED = "Fine. It'll remember this.";
  const ENDING = { title: "You pressed it 50 times.", text: "It took {time}. The button did nothing the entire time. There was never anything under it. The goose would like you to know it watched all of it." };
  // ===== END OF JOKES =====

  const { $, el, art, GOOSE, donut, still } = window.Playroom;
  const stage = $("[data-stage]"), arena = $("[data-arena]"), big = $("[data-big]"), label = $("[data-label]"), say = $("[data-say]");
  const cast = $("[data-cast]"), rain = $("[data-rain]"), title = $("[data-title]"), count = $("[data-count]"), end = $("[data-end]");
  const footer = $(".footer p"), first = { label: label.textContent, say: say.textContent, title: title.textContent, tab: document.title, footer: footer.textContent };
  let presses = 0, started = 0, running = 0; // running: how far the button dodges, 0 when it doesn't

  const on = (...names) => stage.classList.add(...names.map((n) => `is-${n}`));
  const off = (...names) => stage.classList.remove(...names.map((n) => `is-${n}`));
  const add = (name, node) => { node.dataset.who = name; cast.append(node); return node; };
  const who = (name) => cast.querySelector(`[data-who="${name}"]`);
  const drop = (...names) => names.forEach((name) => who(name)?.remove());
  const paper = (name, [head, text]) => { const note = el("div", "p-memo"); note.append(el("strong", "", head), el("span", "", text)); return add(name, note); };
  const mooed = (text) => text.replace(/[A-Za-z'’]+/g, (word) => (word[0] === word[0].toUpperCase() ? "Moo" : "moo"));

  function runAway() {
    if (!running || still.matches) return;
    const room = (arena.clientWidth - big.offsetWidth) / 2, reach = Math.max(0, Math.min(room, running));
    const side = big.dataset.side === "1" ? -1 : 1;
    big.dataset.side = String(side);
    big.style.translate = `${Math.round(side * reach * (0.6 + Math.random() * 0.4))}px ${Math.round(Math.random() * 60 - 30)}px`;
  }

  const EFFECTS = {
    sign: () => add("sign", el("div", "p-sign-post", "NO")),
    sulk: () => on("sulk"),
    disappointed: () => { title.textContent = "Button of Disappointment"; },
    tilt: () => on("tilt"),
    goose: () => add("goose", art(GOOSE, "p-goose")),
    tab: () => { document.title = "please stop"; },
    small: () => on("small"),
    dodge: () => { running = 150; if (still.matches) say.textContent = NO_DODGE; runAway(); },
    dodgeMore: () => { running = 320; runAway(); },
    dodgeStop: () => { running = 0; big.style.translate = ""; off("small"); },
    memo: () => { drop("sign"); paper("memo", MEMO); },
    moosy: () => {
      const box = el("div", "p-moosy"), img = el("img");
      img.src = "/moosy-ceo-cutout.png"; img.alt = "Moosy, watching you";
      box.append(img, art(`<svg viewBox="0 0 536 648" aria-hidden="true" stroke="#2b1d14" stroke-linecap="round"><g fill="#8a5a36" stroke-width="6"><path d="M182 184A28 28 0 0 1 238 178Z"/><path d="M306 186A28 28 0 0 1 362 192Z"/></g><path d="M168 158L236 138M306 144L376 170" stroke-width="15"/></svg>`));
      add("moosy", box);
    },
    frown: () => { who("moosy").classList.add("is-sad"); who("moosy").querySelector("img").alt = "Moosy, deeply disappointed"; },
    moo: () => { title.textContent = "Mootton of Moogret"; cast.querySelectorAll(".p-memo *").forEach((n) => { n.textContent = mooed(n.textContent); }); },
    mooMore: () => { footer.textContent = mooed(first.footer); },
    decoys: () => {
      title.textContent = first.title; footer.textContent = first.footer; drop("memo");
      const spot = Math.floor(Math.random() * 3);
      WRONG_BUTTON.forEach((line, i) => {
        const fake = el("button", "p-big p-fake"); fake.type = "button";
        fake.append(el("span", "", PRESSES[presses - 1][0]));
        fake.addEventListener("click", () => { say.textContent = line; fake.disabled = true; fake.firstChild.textContent = "Ow"; });
        if (i < spot) big.before(fake); else arena.append(fake);
      });
      on("crowd");
    },
    decoysGone: () => { arena.querySelectorAll(".p-fake").forEach((fake) => fake.remove()); off("crowd", "sulk"); big.focus({ preventScroll: true }); },
    mirror: () => on("mirror"),
    disguise: () => big.append(art(`<svg viewBox="0 0 120 80" aria-hidden="true" fill="none" stroke="#2b1d14" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"><circle cx="34" cy="26" r="19" fill="#fffaf0"/><circle cx="86" cy="26" r="19" fill="#fffaf0"/><path d="M53 24Q60 18 67 24M15 22L4 16M105 22L116 16"/><path d="M60 58C50 46 32 50 24 64C40 72 54 70 60 60C66 70 80 72 96 64C88 50 70 46 60 58Z" fill="#2b1d14"/></svg>`, "p-disguise")),
    unmask: () => { big.querySelector(".p-disguise")?.remove(); off("mirror"); },
    invoice: () => paper("invoice", INVOICE),
    night: () => on("night"),
    donuts: () => {
      for (let i = 0; i < 12; i++) {
        const d = art(donut(["#ff9ec4", "#7a4a2b", "#f0b429", "#7fc4e8"][i % 4]), "p-drop");
        d.style.cssText = `left:${(i * 8.3 + Math.random() * 4).toFixed(1)}%;--rest:${Math.floor(Math.random() * 80)}%;animation-delay:${(-Math.random() * 7).toFixed(2)}s;animation-duration:${(6 + Math.random() * 3).toFixed(2)}s`;
        rain.append(d);
      }
    },
    progress: () => { const bar = el("div", "p-bar"); bar.append(el("span", "", "Regret: 50%")); drop("invoice"); add("bar", bar); },
    stale: () => on("stale"),
    goose2: () => { const friend = add("goose2", art(GOOSE, "p-goose is-friend")); cast.prepend(friend); },
    flip: () => { on("flip"); drop("bar"); },
    tiltMore: () => { off("tilt"); on("tilt-more"); },
    resign: () => { const box = who("moosy"); box.replaceChildren(el("div", "p-empty", "On leave. Ask the goose.")); },
    crown: () => { who("goose").append(art(`<svg viewBox="0 0 60 40" aria-hidden="true" stroke="#2b1d14" stroke-width="4" stroke-linejoin="round"><path d="M6 34L4 8L18 20L30 4L42 20L56 8L54 34Z" fill="#f0b429"/></svg>`, "p-crown")); footer.textContent = "Copyright 2026 Goose. Bread reserved."; },
    honk: () => { title.textContent = "Honk of Honk"; document.title = "HONK"; },
    huge: () => { off("flip"); on("huge"); },
    cracks: () => on("cracks"),
    shiver: () => { off("huge"); on("shiver"); },
    flat: () => { off("shiver"); on("flat"); },
    jury: () => { drop("moosy", "goose", "goose2"); rain.replaceChildren(); off("flat", "stale", "tilt-more"); const box = el("div", "p-jury"); for (let i = 0; i < 12; i++) box.append(art(GOOSE, "p-goose")); add("jury", box); },
    guilty: () => { paper("guilty", GUILTY); title.textContent = "Button of Evidence"; },
    gray: () => on("gray"),
    sorry: () => { drop("guilty"); paper("sorry", SORRY); },
    slide: () => { drop("sorry"); on("slide"); },
    hands: () => { off("slide"); who("jury").classList.add("is-close"); },
    empty: () => { cast.replaceChildren(); off("night", "cracks", "gray"); title.textContent = "Button"; document.title = "last chance"; },
    ending: () => {
      const seconds = Math.max(1, Math.round((Date.now() - started) / 1000)), minutes = Math.floor(seconds / 60);
      const plural = (n, unit) => `${n} ${unit}${n === 1 ? "" : "s"}`;
      const time = minutes ? `${plural(minutes, "minute")} and ${plural(seconds % 60, "second")}` : plural(seconds, "second");
      title.textContent = first.title; document.title = first.tab;
      $("[data-end-title]").textContent = ENDING.title;
      $("[data-end-text]").textContent = ENDING.text.replace("{time}", time);
      $("[data-end-goose]").replaceChildren(art(GOOSE, "p-goose"));
      stage.hidden = true; end.hidden = false;
      $("[data-end-title]").focus({ preventScroll: true });
    }
  };

  // Puts back everything any press ever changed.
  function reset(line = first.say) {
    presses = 0; running = 0;
    stage.className = "p-stage"; stage.hidden = false; end.hidden = true;
    big.style.translate = ""; big.querySelector(".p-disguise")?.remove();
    arena.querySelectorAll(".p-fake").forEach((fake) => fake.remove());
    cast.replaceChildren(); rain.replaceChildren();
    label.textContent = first.label; say.textContent = line; count.textContent = "Presses: 0";
    title.textContent = first.title; document.title = first.tab; footer.textContent = first.footer;
  }

  big.addEventListener("click", () => {
    if (!presses) started = Date.now();
    const [words, line, effect] = PRESSES[presses++];
    label.textContent = words; say.textContent = line; count.textContent = `Presses: ${presses}`;
    if (effect) EFFECTS[effect]();
  });
  // It only runs from a mouse, and gets caught after a few tries. Touch and keyboard can always press it.
  let escapes = 0;
  big.addEventListener("pointerenter", (event) => {
    if (event.pointerType !== "mouse" || !running) return;
    if (++escapes % 4) runAway();
  });
  $("[data-stop]").addEventListener("click", () => reset(presses ? STOPPED : "It hadn't started."));
  $("[data-again]").addEventListener("click", () => { reset(); big.focus({ preventScroll: true }); });
})();
