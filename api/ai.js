// Kankhowa AI proxy — Vercel Edge Function.
// The browser POSTs here; we forward to OpenRouter using the server-side key
// (process.env.OPENROUTER_API_KEY) and stream the response back. The key
// never reaches the client. Set the env var in Vercel → Project → Settings
// → Environment Variables. Do NOT commit it to source.

export const config = { runtime: "edge" };

const ALLOWED_MODELS = new Set([
  "openrouter/elephant-alpha",
  "google/gemma-4-31b-it:free",
  "google/gemma-3-12b-it:free",
  "meta-llama/llama-3.3-70b-instruct:free",
  "deepseek/deepseek-r1:free",
  "qwen/qwen-2.5-72b-instruct:free",
  "openrouter/auto",
]);

const MAX_INPUT_CHARS = 8000;
const MAX_TOKENS_CAP  = 600;
const MAX_MESSAGES    = 10;

export default async function handler(req) {
  if (req.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: corsHeaders(req),
    });
  }
  if (req.method !== "POST") {
    return json({ error: "method-not-allowed" }, 405, req);
  }

  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) {
    return json({ error: "ai-not-configured" }, 503, req);
  }

  // Origin gate: in production, reject anything that isn't from our own host.
  // Allow any origin in dev (no Vercel deployment URL set) so local testing works.
  const origin = req.headers.get("origin") || "";
  const referer = req.headers.get("referer") || "";
  const host = process.env.VERCEL_URL || "";
  if (host) {
    const ok =
      origin.endsWith(host) ||
      referer.includes(host) ||
      origin.endsWith(".vercel.app") ||  // preview deploys
      referer.includes(".vercel.app");
    if (!ok) {
      return json({ error: "origin-not-allowed" }, 403, req);
    }
  }

  let body;
  try {
    body = await req.json();
  } catch {
    return json({ error: "bad-json" }, 400, req);
  }

  const messages = Array.isArray(body.messages) ? body.messages.slice(0, MAX_MESSAGES) : [];
  const totalLen = messages.reduce((s, m) => s + (typeof m.content === "string" ? m.content.length : 0), 0);
  if (totalLen === 0) return json({ error: "empty-input" }, 400, req);
  if (totalLen > MAX_INPUT_CHARS) return json({ error: "input-too-large", limit: MAX_INPUT_CHARS }, 413, req);

  const requested = typeof body.model === "string" ? body.model : "openrouter/auto";
  const model = ALLOWED_MODELS.has(requested) ? requested : "openrouter/auto";

  const payload = {
    model,
    messages,
    max_tokens: clamp(body.max_tokens, 1, MAX_TOKENS_CAP, 500),
    temperature: clampF(body.temperature, 0, 2, 0.4),
    stream: body.stream !== false,
  };

  const upstream = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "HTTP-Referer": host ? `https://${host}` : "https://kankhowa.vercel.app",
      "X-Title": "Kankhowa",
    },
    body: JSON.stringify(payload),
  });

  if (!upstream.ok) {
    const text = await upstream.text();
    return json({ error: "upstream", status: upstream.status, detail: text.slice(0, 240) }, upstream.status, req);
  }

  return new Response(upstream.body, {
    status: 200,
    headers: {
      ...corsHeaders(req),
      "content-type": upstream.headers.get("content-type") || "text/event-stream",
      "cache-control": "no-cache, no-transform",
    },
  });
}

function clamp(v, min, max, def) {
  const n = Number(v);
  if (!Number.isFinite(n)) return def;
  return Math.max(min, Math.min(max, Math.trunc(n)));
}
function clampF(v, min, max, def) {
  const n = Number(v);
  if (!Number.isFinite(n)) return def;
  return Math.max(min, Math.min(max, n));
}
function corsHeaders(req) {
  const origin = req.headers.get("origin") || "*";
  return {
    "access-control-allow-origin": origin,
    "access-control-allow-methods": "POST, OPTIONS",
    "access-control-allow-headers": "content-type",
    "vary": "origin",
  };
}
function json(obj, status, req) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: {
      ...corsHeaders(req),
      "content-type": "application/json",
    },
  });
}
