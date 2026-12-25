// Owner dashboard. The server checks who is asking on every request; this page only draws.
(function () {
  const $ = (s) => document.querySelector(s);
  const url = window.MOOSIFY_CONFIG?.apiUrl || "";
  const base = url.includes("PLACEHOLDER") ? "" : url.replace(/\/$/, "");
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

  function row(text, label, action, used) {
    const item = document.createElement("li");
    const span = document.createElement("span");
    const button = document.createElement("button");
    span.textContent = text;
    button.type = "button";
    button.textContent = label;
    button.addEventListener("click", action);
    if (used) span.className = "used";
    item.append(span, button);
    return item;
  }

  function empty(text) {
    const item = document.createElement("li");
    item.textContent = text;
    return item;
  }

  function draw() {
    $("[data-ai]").textContent = state.aiOff ? "The AI is OFF for everyone." : "The AI is on.";
    $("[data-ai-button]").textContent = state.aiOff ? "Turn AI on" : "Shut down AI";

    const wanted = $("[data-search]").value.trim().toUpperCase();
    const codes = state.codes.filter((c) => c.code.includes(wanted)).map((c) =>
      row(`${c.code} \u00b7 ${new Date(c.created_at).toLocaleDateString()}${c.claimed ? " \u00b7 sticker given" : ""}`,
        c.claimed ? "Undo" : "Give sticker",
        () => call("claim", { code: c.code, claimed: !c.claimed }), c.claimed));
    $("[data-codes]").replaceChildren(...(codes.length ? codes : [empty(wanted ? "Not a real code." : "No winners yet.")]));

    const bans = state.bans.map((b) => row(b.email, "Unban", () => call("unban", { id: b.id })));
    $("[data-bans]").replaceChildren(...(bans.length ? bans : [empty("Nobody is banned.")]));
  }

  $("[data-ai-button]").addEventListener("click", () => call("ai", { off: !state.aiOff }));
  $("[data-search]").addEventListener("input", draw);
  $("[data-ban]").addEventListener("submit", async (event) => {
    event.preventDefault();
    const input = event.currentTarget.querySelector("input");
    if (await call("ban", { email: input.value })) input.value = "";
  });
  call("state");
})();
