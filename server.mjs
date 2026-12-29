import { createServer } from "node:http";
import { existsSync, readdirSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { MOOSY_SYSTEM_PROMPT, transcriptFromHistory } from "./moosy-prompt.js";
import { askAI } from "./ai.js";
import { play } from "./play.js";

const root = fileURLToPath(new URL(".", import.meta.url));
const port = Number(process.env.PORT || 4173);
// Local dev server: listen on loopback only unless HOST is set explicitly.
const host = process.env.HOST || "127.0.0.1";

const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon"
};

// Only these top-level folders/files are part of the website. Everything else
// (.env, .git, node_modules, server code, tests) must never be served.
const publicRoots = new Set([
  "index.html", "404.html", "download.png", "art.png", "moosy-ceo-cutout.png",
  "assets", "Ophones", "products", "shop", "features", "login", "chat",
  "cart", "checkout", "mobile-lab", "playroom"
]);
// Seasonal theme folders (any top-level folder holding a theme.css, e.g. winter/)
for (const item of readdirSync(root, { withFileTypes: true })) {
  if (item.isDirectory() && existsSync(join(root, item.name, "theme.css"))) publicRoots.add(item.name);
}

function sendJson(res, status, body) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(body));
}

async function readRequestJson(req) {
  let body = "";
  for await (const chunk of req) {
    body += chunk;
    if (body.length > 20_000) throw new Error("Request too large");
  }
  return JSON.parse(body || "{}");
}

async function handleMoosy(req, res) {
  // Parse incoming JSON payload
  const payload = await readRequestJson(req);

  // Maintenance mode – CHAT_STATUS=down on the server, or the client says so
  if (process.env.CHAT_STATUS === "down" || payload.chatStatus === "down") {
    sendJson(res, 200, { reply: "Our help desk chat is currently offline for testing. Check back soon!" });
    return;
  }

  if (typeof payload.message !== "string" || payload.message.trim() === "") {
    sendJson(res, 400, { error: "Message is required" });
    return;
  }
  const userMessage = payload.message.slice(0, 2000);

  const providers = [
    {
      name: "Cerebras",
      url: "https://api.cerebras.ai/v1/chat/completions",
      model: "qwen-3.8-27b",
      key: process.env.CEREBRAS_API_KEY
    },
    {
      name: "Groq",
      url: "https://api.groq.com/openai/v1/chat/completions",
      model: "llama-3.1-8b-instant",
      key: process.env.GROQ_API_KEY
    },

  ];

  for (const p of providers) {
    if (!p.key) continue; // skip if API key not configured
    try {
// Build the messages array, preserving any prior conversation history
        const messages = [{ role: "system", content: MOOSY_SYSTEM_PROMPT }];
        const earlier = Array.isArray(payload.history) ? transcriptFromHistory(payload.history, 10) : null;
        if (earlier) messages.push({ role: "user", content: earlier });
        messages.push({ role: "user", content: userMessage });
        const body = {
          model: p.model,
          messages,
          temperature: 0.7
        };
      const resp = await fetch(p.url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${p.key}`
        },
        body: JSON.stringify(body)
      });
      if (resp.status === 429) continue; // rate limited – try next provider
      if (!resp.ok) continue; // any error – try next
      const data = await resp.json();
      let reply = "";
      if (data.choices && data.choices[0]) {
        reply = data.choices[0].message?.content ?? data.choices[0].message ?? data.output_text ?? "";
      } else if (data.output) {
        reply = data.output;
      }
      if (reply) {
        sendJson(res, 200, { reply: reply.trim() });
        return;
      }
    } catch (e) {
      // Network or other error – move to next provider
      continue;
    }
  }
  const fallbackReply = `I’m here to help you with phones, donuts, flights, and cell plans. Ask me about any product or tell me what you’re looking for.`;
  sendJson(res, 200, { reply: fallbackReply, fallback: true });
}


function sendNotFound(res) {
  res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
  res.end("Not found");
}

async function handleStatic(req, res) {
  const url = new URL(req.url, `http://${req.headers.host}`);
  let requested;
  try {
    requested = decodeURIComponent(url.pathname);
  } catch {
    sendNotFound(res);
    return;
  }
  if (requested.endsWith("/")) requested += "index.html";
  const safePath = normalize(requested).replace(/^[/\\]+/, "");
  const filePath = join(root, safePath);
  const topLevel = safePath.split(/[/\\]/)[0];
  const ext = extname(filePath);

  if (!filePath.startsWith(root) || !publicRoots.has(topLevel) || !mimeTypes[ext]) {
    sendNotFound(res);
    return;
  }

  try {
    const content = await readFile(filePath);
    res.writeHead(200, { "Content-Type": mimeTypes[ext] });
    res.end(content);
  } catch {
    sendNotFound(res);
  }
}

createServer((req, res) => {
  if (req.method === "POST" && req.url === "/api/moosy") {
    handleMoosy(req, res).catch((error) => {
      sendJson(res, 400, { error: error instanceof SyntaxError ? "Invalid JSON" : error.message });
    });
    return;
  }
  if (req.method === "POST" && req.url === "/api/play") {
    readRequestJson(req)
      .then((body) => (process.env.CHAT_STATUS === "down" ? { status: 200, body: { off: true } } : play(body, (...args) => askAI(process.env, ...args))))
      .then((result) => sendJson(res, result.status, result.body))
      .catch((error) => sendJson(res, 400, { error: error instanceof SyntaxError ? "Invalid JSON" : error.message }));
    return;
  }
  handleStatic(req, res);
}).listen(port, host, () => {
  console.log(`Moosify running at http://${host}:${port}`);
  const hasProvider = process.env.CEREBRAS_API_KEY || process.env.GROQ_API_KEY;
  console.log(hasProvider ? "Moosy API brain enabled." : "Moosy local fallback only: set CEREBRAS_API_KEY or GROQ_API_KEY to enable the API brain.");
});
