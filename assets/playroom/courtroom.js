// Tiny Courtroom
(function () {
  // ===== JOKES. Add lines to any list. =====
  // {topic} what the argument is about       {winner} / {loser}  "Person 1" or "Person 2"
  // {won} / {lost} what each of them said    {someone} either person, picked at random
  const OPENING = [
    "The court will now hear {topic}. The court was asleep and wants that on the record.",
    "{topic}. The court left a perfectly good bath for this.",
    "The court has heard theft, fraud and one haunted canoe. Nothing prepared it for {topic}.",
    "Whoever ate the gavel, the court forgives you. Now. {topic}.",
    "The court has read nothing and is already furious. {topic}. Go.",
    "All rise. Not like that. Sit down. The matter is {topic}."
  ];
  const EVIDENCE = [
    "A damp waffle. It has asked not to be named.",
    "Four hours of security footage. It's a goose staring into the camera.",
    "A drawing of the crime. The crime is wearing roller skates.",
    "The last donut. It is now the judge's lunch. Evidence is closed.",
    "A map of {someone}'s sock drawer. There are tunnels.",
    "One shoe, still running.",
    "A signed confession from a horse. Nobody asked the horse.",
    "A jar labeled “do not open.” The court opened it. The court would like to go home."
  ];
  const WITNESS = [
    "A goose takes the stand. It bites the stand.",
    "An expert on {topic} is called. He cries and climbs out of a window.",
    "Three raccoons in one coat testify. Two of them disagree.",
    "A pigeon swears to tell the truth, then asks what the truth pays.",
    "{someone}'s own shoelaces testify against them for nine minutes. It's devastating.",
    "The witness is a cactus. Both sides try to hug it for sympathy.",
    "Judge Moosy calls himself as a witness, objects to himself, and wins."
  ];
  const VERDICT = [
    "{winner} wins. {lost} is what people say right before they fall down a well.",
    "{winner} wins. The court played {lost} backwards and it was still wrong.",
    "{winner} wins. {won} made the whole jury cry. The jury is twelve onions.",
    "{winner} wins. {lost} has the strength of wet bread.",
    "{winner} wins, and the court hates it. {won} will be carved into a ham.",
    "{winner} wins. As {loser} said {lost}, a giant donut fell on them. They popped back up. Still wrong.",
    "{winner} wins. {lost} is a stupid argument, and the court once sued a cloud.",
    "{winner} wins. The court asked a goose about {lost} and the goose left the country."
  ];
  const NOBODY = [ // about 1 case in 8: they both lose
    "Nobody wins. {won}? {lost}? The court gives everything to the goose.",
    "You both lose. Between {won} and {lost}, arguing has been set back four hundred years."
  ];
  const TWINS = "You both said {won}. You agree. You came here and you AGREE. The goose wins.";
  const SENTENCE = [
    "{loser} must call {winner} “Captain” until Thursday.",
    "{loser} must apologize to a sock, in public, until it forgives them.",
    "{loser} is banned from spoons until spring.",
    "{loser} must narrate {winner}'s next meal like a nature documentary.",
    "{loser} will be launched into orbit by moose and collected on Friday.",
    "{loser} must knock before entering any conversation.",
    "{loser} must race a snail and be gracious about losing.",
    "{loser} must introduce {winner} to every dog they meet for a week.",
    "{loser}'s new middle name is “Incorrect.”"
  ];
  const SENTENCE_BOTH = [
    "Both of you must carry a couch to nowhere and back.",
    "Both of you must share one coat until somebody says sorry.",
    "Both of you are grounded. The goose has your keys."
  ];
  const APPEAL_WON = [
    "Granted. Judge Moosy had the papers upside down. He was also upside down.",
    "Granted. The goose has returned the bribe.",
    "Granted. The court flipped a donut and it landed frosting side up."
  ];
  const APPEAL_LOST = [
    "Denied. Judge Moosy laughed until he had to be restuffed. He added a punishment.",
    "Denied. The appeal was written on a napkin. The napkin was also wrong. One more punishment.",
    "Denied. You woke him up for this. It just got worse."
  ];
  const WAITING = "Judge Moosy is reading. His lips are moving.";
  const PAUSE = 1900; // milliseconds between parts of the trial
  // ===== END OF JOKES =====

  const { $, deck, el, still, ask, serious, SERIOUS } = window.Playroom;
  const deal = Object.fromEntries(Object.entries({ OPENING, EVIDENCE, WITNESS, VERDICT, NOBODY, SENTENCE, SENTENCE_BOTH, APPEAL_WON, APPEAL_LOST }).map(([k, v]) => [k, deck(v)]));
  const form = $("[data-case]"), trial = $("[data-trial]"), record = $("[data-record]"), bench = $("[data-bench]");
  const skip = $("[data-skip]"), appeal = $("[data-appeal]"), fresh = $("[data-new]"), caseName = $("[data-case-name]");
  const people = ["Person 1", "Person 2"];
  let topic, said, winner, appealed, queue = [], timer, hurry; // winner: 0, 1, or null when both lose. hurry() stops waiting for the AI

  const tidy = (text) => text.trim().replace(/\s+/g, " ").replace(/[.,;:]+$/, "");
  const agree = () => { const [a, b] = said.map((s) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "")); return !!a && a === b; };
  // The owner can rig the court from the dashboard. Undefined means it's fair.
  const rigged = () => ({ one: 0, two: 1, goose: null })[document.documentElement.dataset.court];
  function pickWinner() {
    if (agree()) return null;
    if (rigged() !== undefined) return rigged();
    return Math.random() < 1 / 8 ? null : Math.random() < 0.5 ? 0 : 1;
  }
  const quote = (text) => `“${text}”`;
  function fill(line) {
    const w = winner ?? 0;
    const words = { topic: quote(topic), winner: people[w], loser: people[1 - w], won: quote(said[w]), lost: quote(said[1 - w]), someone: people[Math.random() < 0.5 ? 0 : 1] };
    return line.replace(/\{(\w+)\}/g, (_, key) => words[key])
      .replace(/([!?])”[.,]/g, "$1”").replace(/”([.,])/g, "$1”"); // full stops go inside the quote
  }
  // "ai" holds whatever parts the AI wrote. Anything it left out comes from the lists.
  const ruling = (ai) => winner === null
    ? [["Verdict", agree() ? fill(TWINS) : ai.verdict || fill(deal.NOBODY()), true], ["Sentence", ai.sentence || deal.SENTENCE_BOTH()]]
    : [["Verdict", ai.verdict || fill(deal.VERDICT()), true], ["Sentence", ai.sentence || fill(deal.SENTENCE())]];
  const askJudge = (appeal) => ask({ game: "courtroom", topic, one: said[0], two: said[1], winner: winner === null ? 0 : winner + 1, appeal });

  function show([title, text, bang]) {
    const row = el("li", bang ? "p-verdict" : "");
    row.append(el("strong", "", title), el("p", "", text));
    record.append(row);
    row.scrollIntoView({ block: "nearest", behavior: still.matches ? "instant" : "smooth" });
    if (bang) { bench.classList.remove("p-bang"); void bench.offsetWidth; bench.classList.add("p-bang"); }
  }
  function next() {
    clearTimeout(timer);
    show(queue.shift());
    if (queue.length) timer = setTimeout(next, PAUSE);
    else buttons(false);
  }
  function buttons(busy) {
    const wasOnSkip = document.activeElement === skip;
    skip.hidden = !busy;
    appeal.hidden = busy || appealed;
    fresh.hidden = busy;
    if (!busy && wasOnSkip) (appealed ? fresh : appeal).focus({ preventScroll: true });
  }
  // Shows the first part right away, which covers most of the wait for the AI. "rest" turns its answer into the other parts.
  async function hear(first, asking, rest) {
    buttons(true);
    show(first);
    const start = Date.now(), wait = el("li", "p-wait", WAITING);
    const slow = setTimeout(() => record.append(wait), PAUSE);
    let rushed = false;
    const answer = await Promise.race([asking, new Promise((done) => { hurry = () => { rushed = true; done(null); }; })]);
    hurry = null; clearTimeout(slow); wait.remove();
    queue = rest(answer?.parts || {});
    if (rushed || still.matches) while (queue.length) next();
    else timer = setTimeout(next, Math.max(0, PAUSE - (Date.now() - start)));
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const data = new FormData(form);
    topic = tidy(data.get("topic")); said = [tidy(data.get("one")), tidy(data.get("two"))];
    if (!topic || !said[0] || !said[1]) return;
    winner = pickWinner();
    appealed = false;
    record.replaceChildren();
    caseName.textContent = `Case ${Math.floor(Math.random() * 9000) + 1000}: ${topic}`;
    form.hidden = true; trial.hidden = false;
    caseName.focus({ preventScroll: true });
    bench.scrollIntoView({ block: "center", behavior: still.matches ? "instant" : "smooth" });
    if (serious([topic, ...said].join(" "), false)) {
      appealed = true;
      show(["Judge Moosy", SERIOUS]); buttons(false);
      return;
    }
    hear(["Opening remarks", fill(deal.OPENING())], askJudge(false), (ai) =>
      [["Exhibit A", ai.exhibit || fill(deal.EVIDENCE())], ["The witness", ai.witness || fill(deal.WITNESS())], ...ruling(ai)]);
  });
  skip.addEventListener("click", () => { if (hurry) hurry(); else while (queue.length) next(); });
  appeal.addEventListener("click", () => {
    appealed = true;
    if (!agree() && rigged() === undefined && Math.random() < 0.5) {
      winner = winner === null ? (Math.random() < 0.5 ? 0 : 1) : 1 - winner;
      hear(["Appeal", deal.APPEAL_WON()], askJudge(true), ruling);
    } else {
      hear(["Appeal", deal.APPEAL_LOST(), true], null, () => [["Extra sentence", winner === null ? deal.SENTENCE_BOTH() : fill(deal.SENTENCE())]]);
    }
  });
  fresh.addEventListener("click", () => {
    form.reset(); form.hidden = false; trial.hidden = true;
    form.querySelector("input").focus();
  });
})();
