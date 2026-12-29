// Owner dashboard. The server checks who is asking on every request; this page only draws.
(function () {
  const $ = (s) => document.querySelector(s);
  const url = window.MOOSIFY_CONFIG?.apiUrl || "";
  const base = url.includes("PLACEHOLDER") ? "" : url.replace(/\/$/, "");
  const GAMES = { excuses: "Department of Excuses", courtroom: "Tiny Courtroom", "pet-rock": "Pet Rock", button: "Button of Regret" };
  const RULINGS = { fair: "The judge decides.", one: "Person 1 always wins.", two: "Person 2 always wins.", goose: "Everybody loses to the goose." };
  let state;

  async function call(path, body) {
    let token = "";
    try { token = localStorage.getItem("moosify-session-token") || ""; } catch {}
    try {
      const response = await fetch(`${base}/api/admin/${path}`, {
        method: body ? "POST" : "GET",
        headers: { Authorization: `Bearer ${token}`, ...(body ? { "Content-Type": "application/json" } : {}) },
        body: body ? JSON.stringify(body) : undefined
      });
      const data = await response.json();
      if (response.status === 403) {
        $("[data-panel]").hidden = true;
        $("[data-note]").textContent = "Log in on Moosify with the owner account, then come back.";
        return false;
      }
      if (!response.ok) throw new Error(data.error);
      state = data;
      $("[data-note]").textContent = "";
      $("[data-panel]").hidden = false;
      draw();
      return true;
    } catch (error) {
      $("[data-note]").textContent = error.message || "Could not reach the server.";
      return false;
    }
  }

  function row(text, label, action) {
    const item = document.createElement("li");
    const span = document.createElement("span");
    span.textContent = text;
    item.append(span);
    if (label) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "button orange";
      button.textContent = label;
      button.addEventListener("click", action);
      item.append(button);
    }
    return item;
  }

  function empty(text) {
    const item = document.createElement("li");
    item.className = "none";
    item.textContent = text;
    return item;
  }

  function draw() {
    $("[data-ai]").textContent = state.aiOff ? "Off for everyone" : "On";
    $("[data-chat-used]").textContent = `${state.chatUsed.toLocaleString()} of ${state.chatLimit.toLocaleString()} chats today`;
    $("[data-games-ai]").hidden = state.aiOff; // the main switch turns the games off too
    $("[data-play]").textContent = state.gamesAiOff ? "Off in games" : "On in games";
    $("[data-play]").classList.toggle("off", state.gamesAiOff);
    $("[data-play-used]").textContent = `${state.playUsed.toLocaleString()} of ${state.playLimit.toLocaleString()} jokes today`;
    $("[data-play-button]").textContent = state.gamesAiOff ? "Turn on in games" : "Turn off in games";
    $("[data-ai]").classList.toggle("off", state.aiOff);
    $("[data-ai-button]").textContent = state.aiOff ? "Turn AI on" : "Shut down AI";

    const wanted = $("[data-search]").value.trim().toUpperCase();
    const match = state.codes.find((c) => c.code === wanted);
    $("[data-result]").classList.toggle("bad", !match || !!match.claimed || !match.name);
    $("[data-result]").textContent = !wanted ? "" : !match ? "Not a real code." : match.claimed ? "Already redeemed."
      : match.name ? `Valid. It belongs to ${match.name}.` : "Real, but no name yet.";

    const list = (used) => state.codes.filter((c) => !!c.claimed === used && c.code.includes(wanted)).map((c) => {
      const item = used ? row("") : row("", "Redeem", () => {
        if (confirm(`Redeem code ${c.code}${c.name ? ` for ${c.name}` : ""}? This cannot be undone.`)) call("claim", { code: c.code });
      });
      const code = document.createElement("b");
      const name = document.createElement("strong");
      const when = document.createElement("small");
      code.textContent = c.code;
      name.textContent = c.name || "No name yet";
      const time = new Date(c.created_at).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
      when.textContent = `${time}${c.device ? ` · ${c.device}` : ""}`;
      item.firstChild.append(code, name, when);
      item.className = used ? "ticket used" : "ticket";
      return item;
    });
    const open = list(false), done = list(true);
    $("[data-codes]").replaceChildren(...(open.length ? open : [empty("None.")]));
    $("[data-used]").replaceChildren(...(done.length ? done : [empty("None.")]));

    const shut = state.games.filter((g) => g.closed).map((g) => g.game);
    $("[data-games]").replaceChildren(...state.games.map(({ game, closed, visits }) => {
      const item = row("", closed ? "Open" : "Close", () => call("games", { closed: closed ? shut.filter((g) => g !== game) : [...shut, game] }));
      const name = document.createElement("b");
      const count = document.createElement("small");
      name.textContent = GAMES[game];
      count.textContent = `${closed ? "Closed · " : ""}${visits.toLocaleString()} visit${visits === 1 ? "" : "s"} today`;
      item.firstChild.append(name, count);
      item.className = closed ? "game shut" : "game";
      item.querySelector("button").setAttribute("aria-label", `${closed ? "Open" : "Close"} ${GAMES[game]}`);
      return item;
    }));
    const allShut = shut.length === state.games.length;
    $("[data-games-button]").textContent = allShut ? "Open them all" : "Close them all";
    $("[data-ruling]").textContent = RULINGS[state.court];
    document.querySelectorAll("[data-court]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.court === state.court)));
    $("[data-geese]").textContent = state.geese ? "Geese everywhere." : "No geese.";
    $("[data-geese-button]").textContent = state.geese ? "Call off the geese" : "Send geese for 10 minutes";

    $("[data-storm]").textContent = state.storm ? "Snowing hard." : "Calm.";
    $("[data-storm-button]").textContent = state.storm ? "Stop the storm" : "Start a 10 minute storm";
    document.querySelectorAll("[data-mood]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.mood === state.mood)));
    $("[data-live]").textContent = state.announcement ? `Showing: ${state.announcement}` : "Nothing showing.";
    $("[data-clear]").hidden = !state.announcement;
    if (document.activeElement !== $("[data-odds] input")) $("[data-odds] input").value = state.odds;
    $("[data-chance]").textContent = state.odds === 0 ? "Giveaway paused." : `${state.odds}% of new visitors win.`;

    const bans = state.bans.map((b) => row(b.email, "Unban", () => call("unban", { id: b.id })));
    $("[data-bans]").replaceChildren(...(bans.length ? bans : [empty("Nobody is banned.")]));
  }

  $("[data-ai-button]").addEventListener("click", () => call("ai", { off: !state.aiOff }));
  $("[data-play-button]").addEventListener("click", () => call("games-ai", { off: !state.gamesAiOff }));
  $("[data-games-button]").addEventListener("click", () => {
    const allShut = state.games.every((g) => g.closed);
    call("games", { closed: allShut ? [] : state.games.map((g) => g.game) });
  });
  $("[data-storm-button]").addEventListener("click", () => call("storm", { on: !state.storm }));
  $("[data-geese-button]").addEventListener("click", () => call("geese", { on: !state.geese }));
  document.querySelectorAll("[data-court]").forEach((b) => {
    b.className = "button";
    b.addEventListener("click", () => call("court", { winner: b.dataset.court }));
  });
  document.querySelectorAll("[data-mood]").forEach((b) => {
    b.className = "button";
    b.addEventListener("click", () => call("mood", { mood: b.dataset.mood }));
  });
  $("[data-search]").addEventListener("input", draw);
  $("[data-announce]").addEventListener("submit", async (event) => {
    event.preventDefault();
    const input = event.currentTarget.querySelector("input");
    if (input.value.trim() && (await call("announce", { text: input.value }))) input.value = "";
  });
  $("[data-clear]").addEventListener("click", () => call("announce", { text: "" }));
  $("[data-odds]").addEventListener("submit", (event) => {
    event.preventDefault();
    const input = event.currentTarget.querySelector("input");
    input.blur();
    call("odds", { percent: Number(input.value) });
  });
  $("[data-ban]").addEventListener("submit", async (event) => {
    event.preventDefault();
    const input = event.currentTarget.querySelector("input");
    if (await call("ban", { email: input.value })) input.value = "";
  });
  call("state");
})();
