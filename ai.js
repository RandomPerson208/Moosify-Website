// Asks each AI service in turn until one answers. Used by Moosy's chat and the playroom.

const SERVICES = [
  { name: "Cerebras", url: "https://api.cerebras.ai/v1/chat/completions", model: "qwen-3.8-27b", key: "CEREBRAS_API_KEY" },
  { name: "Groq", url: "https://api.groq.com/openai/v1/chat/completions", model: "llama-3.1-8b-instant", key: "GROQ_API_KEY" }
];

const MODEL = "@cf/meta/llama-3.1-8b-instruct-fast"; // the one Cloudflare runs: very cheap, and answers in under a second

const giveUpAfter = (ms, work) => {
  if (!ms) return work;
  let timer;
  const late = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error("Too slow")), ms); });
  return Promise.race([work, late]).finally(() => clearTimeout(timer));
};

// Returns { reply, provider, attempts }. reply is "" when nobody answered; attempts says why, for the logs.
// timeout is for each service, in milliseconds. 0 waits as long as it takes.
export async function askAI(env, messages, { maxTokens = 256, temperature = 0.7, timeout = 0 } = {}) {
  const attempts = [];

  if (env.AI?.run) {
    try {
      const data = await giveUpAfter(timeout, env.AI.run(MODEL, { messages, max_tokens: maxTokens, temperature }));
      const reply = data?.response || data?.choices?.[0]?.message?.content || data?.result?.response || "";
      if (reply) return { reply: reply.trim(), provider: "Cloudflare Workers AI", attempts };
      attempts.push("Workers AI:empty-reply");
    } catch {
      attempts.push("Workers AI:error");
    }
  } else {
    attempts.push("Workers AI:missing-binding");
  }

  for (const { name, url, model: theirs, key } of SERVICES) {
    if (!env[key]) {
      attempts.push(`${name}:missing-key`);
      continue;
    }
    try {
      const resp = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Authorization": `Bearer ${env[key]}` },
        body: JSON.stringify({ model: theirs, messages, temperature, max_tokens: maxTokens }),
        ...(timeout ? { signal: AbortSignal.timeout(timeout) } : {})
      });
      if (!resp.ok) {
        attempts.push(`${name}:${resp.status}`);
        continue;
      }
      const data = await resp.json();
      const choice = data.choices?.[0];
      const reply = choice ? choice.message?.content ?? choice.message ?? data.output_text ?? "" : data.output || "";
      if (reply) return { reply: reply.trim(), provider: name, attempts };
      attempts.push(`${name}:empty-reply`);
    } catch {
      attempts.push(`${name}:network-error`);
    }
  }
  return { reply: "", provider: null, attempts };
}
