// Department of Excuses
(function () {
  // ===== JOKES. Add lines to any list. =====
  // An excuse is START + THEN + END. Every line is a whole sentence, so anything fits with anything.
  // "words" decides which starts to use for what somebody typed. {it} is what they typed.
  const STARTS = [
    { button: "Forgot homework", words: /homework|essay|assignment|project|worksheet|report/, lines: [
      "I finished it in March.",
      "It was so good a museum took it.",
      "I did it in invisible ink, for security.",
      "My dog ate it, then asked for a second draft.",
      "It's done. It's just not speaking to me.",
      "I answered every question, including some you didn't ask."
    ] },
    { button: "Failed a test", words: /\btest\b|quiz|exam|grade|fail/, lines: [
      "I knew every answer. They were for a different test.",
      "My pencil is under investigation.",
      "I was winning until question one.",
      "I let everyone else go first. It's called manners.",
      "My brain was on a school trip.",
      "I wrote the right answers. They moved."
    ] },
    { button: "Forgot a birthday", words: /birthday|anniversary/, lines: [
      "I didn't forget. I was testing you.",
      "Your cake is on its way. By canoe.",
      "The surprise party was so secret nobody told me.",
      "I got you a pony. It got a better offer.",
      "I sang the whole song at midnight. You slept through it.",
      "In moose years it's next week."
    ] },
    { button: "Missed a call", words: /\b(call|text|phone|message|reply)/, lines: [
      "My phone rang so hard it left the building.",
      "I answered in my heart.",
      "I picked up a banana by mistake. We talked for an hour.",
      "My phone is on a silent retreat.",
      "My thumbs were at a conference.",
      "I saw your name and fainted with respect."
    ] },
    { button: "Late", words: /\b(late|tardy|overslept|slept in)\b/, lines: [
      "I left nine hours early.",
      "I was early. Nobody was ready for that.",
      "The bus came, looked at me, and kept going.",
      "My alarm went off, saw its shadow, and went back to bed.",
      "Technically I arrived yesterday.",
      "I was one street away. The street moved."
    ] },
    { button: "Skipped the gym", words: /\bgym|workout|practice|exercise|training/, lines: [
      "I went. The treadmill and I had creative differences.",
      "I was dressed, stretched and halfway down the stairs.",
      "My left shoe called in sick.",
      "I lifted my blanket. It fought back.",
      "They asked me to stop making everyone else look bad.",
      "I was warming up. I'm still warming up."
    ] },
    { button: "Messy room", words: /dish|chore|clean|laundry|trash|garbage|\broom\b|mess/, lines: [
      "I cleaned it so well it turned invisible.",
      "The mess has a lease until June.",
      "I moved one sock. It moved back.",
      "The vacuum looked tired, so I let it sit down.",
      "It's not a mess. It's an exhibit.",
      "The dishes and I are spending some time apart."
    ] }
  ];
  const ANYTHING = [
    "“{it}” was an inside job.",
    "I was never there. I've never been anywhere.",
    "“{it}” is a strong way to put it.",
    "I have a doctor's note. The doctor is a duck.",
    "Let's not use words like “{it}” in front of the donuts.",
    "I was seconds away from being a hero.",
    "The word “{it}” means something very different in moose.",
    "It was like that when I got here."
  ];
  const THEN = [
    "Then a goose in a suit served me papers.",
    "Then forty donuts formed a union and blocked the door.",
    "Then a moose in a hard hat condemned my bathroom with me in it.",
    "Then my shadow quit and I had to train a new one.",
    "Then three raccoons in one coat hired me as their accountant.",
    "Then a tiny town mistook me for their statue and held a ceremony.",
    "Then a vending machine crowned me king.",
    "Then my sandwich reported me missing.",
    "Then I got into a staring contest with an owl. The owl is a professional.",
    "Then a marching band chased me into a lake.",
    "Then my socks eloped.",
    "Then the pigeons needed me for one last job.",
    "Then the moon got too close and everybody had to push.",
    "Then a cloud followed me home and I had to feed it.",
    "Then a wizard turned me into a chair. People sat.",
    "Then my left leg fell asleep and started naming people."
  ];
  const END = [
    "I have witnesses. They're pigeons.",
    "The trial is Thursday.",
    "My lawyer is a goose and he bites.",
    "I can't say more. The soup is listening.",
    "I had proof, but I ate it.",
    "Frankly, I'm the victim here.",
    "There's going to be a documentary.",
    "Please respect my privacy while I buy a trampoline.",
    "I'd do it all again.",
    "Doctors are calling it “a lot.”",
    "If anyone asks, you met a tall man named Bread.",
    "I'm not allowed back in Ohio.",
    "You're welcome, by the way."
  ];
  const STAMPS = ["Approved by goose", "Technically legal", "Filed under lies", "Do not investigate", "Moosy didn't read this", "Valid until lunch", "Smells true"];
  const WAITING = ["Hold on. Getting our story straight.", "One second. Bribing a pigeon.", "Checking what you said last time."];
  // ===== END OF JOKES =====

  const { $, deck, el, still, ask, serious, SERIOUS } = window.Playroom;
  const form = $("[data-ask]"), input = form.querySelector("input"), copy = $("[data-copy]"), slip = $(".p-slip");
  const decks = new Map(STARTS.map((s) => [s, deck(s.lines)]));
  const anything = deck(ANYTHING), then = deck(THEN), end = deck(END), stamp = deck(STAMPS), waiting = deck(WAITING);
  let excuse = "", asking = ""; // asking: what the AI is working on right now

  const plain = deck(ANYTHING.filter((line) => !line.includes("{it}"))); // for words we'd rather not repeat
  function written(it, rude) {
    const kind = STARTS.find((s) => s.words.test(it.toLowerCase()));
    const start = (kind ? decks.get(kind) : rude ? plain : anything)().replaceAll("{it}", () => it);
    return `${start} ${then()} ${end()}`;
  }
  async function write() {
    const it = input.value.trim().replace(/\s+/g, " ").replace(/[.!?]+$/, "") || "Everything";
    if (it === asking) return;
    asking = it;
    $("[data-re]").textContent = it;
    $("[data-excuse]").textContent = waiting();
    slip.classList.add("p-busy");
    slip.scrollIntoView({ block: "nearest", behavior: still.matches ? "instant" : "smooth" });
    const real = serious(it);
    const answer = real ? null : await ask({ game: "excuses", it });
    if (asking !== it) return; // they asked for something else while we waited
    asking = "";
    slip.classList.remove("p-busy");
    slip.classList.toggle("p-real", real);
    excuse = real ? SERIOUS : answer?.text && answer.text !== excuse ? answer.text : written(it, answer?.skip);
    $("[data-excuse]").textContent = excuse;
    $("[data-number]").textContent = `No. ${String(Math.floor(Math.random() * 1e5)).padStart(5, "0")}`;
    $("[data-stamp]").textContent = stamp();
    copy.hidden = false;
    copy.querySelector("span").textContent = "Copy excuse";
    slip.classList.remove("p-fresh"); void slip.offsetWidth; slip.classList.add("p-fresh"); // replay the stamp
  }

  for (const { button } of STARTS) {
    const chip = el("button", "p-chip", button);
    chip.type = "button";
    chip.addEventListener("click", () => { input.value = button; write(); });
    $("[data-quick]").append(chip);
  }
  form.addEventListener("submit", (event) => { event.preventDefault(); write(); });
  copy.addEventListener("click", async () => {
    let said = "Copied. Good luck.";
    try {
      await navigator.clipboard.writeText(excuse);
    } catch { // no clipboard here, so select it for them instead
      getSelection().selectAllChildren($("[data-excuse]"));
      said = "Selected. Copy it yourself.";
    }
    copy.querySelector("span").textContent = said;
  });
})();
