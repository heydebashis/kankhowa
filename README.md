# Kankhowa — Assamese Keyboard

A premium phonetic Assamese keyboard with AI assistance. Type romanised Assamese (e.g. `nomoskar`) and get correct Assamese script (নমস্কাৰ) — with a full matra strip, conjunct picker, and AI continue/translate/polish/fix/explain actions.

By [Debashis](https://x.com/heydebashis).

## Run locally

No build step. Just serve the directory:

```bash
python3 -m http.server 8765
# open http://localhost:8765
```

## Deploy to Vercel

This repo is Vercel-ready: a static site at the root with one Edge Function at `api/ai.js`.

1. Import the repo on https://vercel.com/new.
2. **Settings → Environment Variables** add:
   - `OPENROUTER_API_KEY` = your OpenRouter key (Production + Preview)
3. Deploy. The `/api/ai` endpoint will proxy AI requests using the env-var key — the key never reaches the browser.

If `OPENROUTER_API_KEY` is not set, the AI chips return a friendly "Server AI is not configured" message; users can still bring their own key via Tweaks → OpenRouter API key.

## Structure

```
/
├── index.html        # entry
├── app.jsx           # React app (uses Babel-standalone in-browser; no build)
├── engine.js         # phonetic transliteration engine + dictionary
├── api/
│   └── ai.js         # Edge Function proxy → OpenRouter
├── vercel.json       # security headers, clean URLs
├── project/          # design references, screenshots, original transliterator
└── README.md
```

## Security

- The OpenRouter key lives **only** in Vercel env vars (server-side). Never in source.
- `api/ai.js` enforces an allowed-models whitelist, max input length, max tokens, and an origin gate (in production) so the proxy can't be abused as a free OpenRouter relay.
- User-supplied keys (Tweaks panel) are stored in `localStorage` only.

## Stack

- React 18 + Babel-standalone (no bundler — single-file simplicity)
- Vercel Edge Functions for the AI proxy
- OpenRouter for model routing (default: `openrouter/elephant-alpha`, fallback chain to free Gemma/Llama/DeepSeek/Qwen)
