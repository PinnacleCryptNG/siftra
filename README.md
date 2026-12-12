# Siftra

AI crypto **investigation desk** for the Binance Agent OS hackathon.

Siftra is not a trading dashboard and not a generic chatbot. You ask a question. It retrieves live Binance evidence through a closed set of five tools, verifies what actually matters, and tells you what can genuinely be concluded — including when the evidence is not enough.

```
Ask a question
  → retrieve live evidence
    → verify signals
      → rank by attention
        → conclude only what the evidence supports
```

## Architecture

```
Browser (Next.js desk)
  POST /backend/investigate          same-origin rewrite
        │
        ▼
backend/server.js                   GET /health, POST /investigate
        │
        ▼
backend/agent/agent.js             orchestrator (LLM or mock provider)
        │
        ├─ agent/toolRegistry.js     the only tools the model can call
        │     search_token
        │     get_token_metadata
        │     get_market_data
        │     get_price_history
        │     audit_token
        │
        ├─ agent_os/tokenInfo.js     Binance Agent OS adapter (no shell)
        │     imports .agents/skills/query-token-info/scripts/cli.mjs
        │     commands: search, meta, dynamic, kline
        │
        └─ agent_os/tokenAudit.js    Binance Agent OS adapter (no shell)
              HTTP call documented by .agents/skills/query-token-audit
              endpoint: web3.binance.com token audit API

Then (always, regardless of provider):
  investigation/normalize.js   → evidence objects
  investigation/signals.js     → deterministic verify + attention ranking
```

### Where Binance Agent OS / skills are used

Siftra does **not** shell out to the Binance CLI. The model never sees the filesystem or skill scripts. Two installed skills are used, and only through the adapters above:

| Skill | Path | How Siftra uses it |
|---|---|---|
| `query-token-info` | `.agents/skills/query-token-info/` | `backend/agent_os/tokenInfo.js` imports `COMMANDS` / `call` from `scripts/cli.mjs` and runs `search`, `meta`, `dynamic`, and `kline`. |
| `query-token-audit` | `.agents/skills/query-token-audit/` | `backend/agent_os/tokenAudit.js` calls the public audit HTTP endpoint and headers documented in that skill. Native assets return `audit unavailable`. |

Other files under `.agents/skills/` are the installed Agent OS skill pack. Siftra does not register them as tools. Wallet tracking, news, social, trading, and forecasting are out of scope.

### What is frozen

- Backend API: `GET /health`, `POST /investigate` with `{ question }` and/or `{ token }` (`token` is `BNB` or an EVM `0x` address only).
- Five registered tools. No additional tools.
- Deterministic verification and ranking in `investigation/signals.js` (attention priority, not an investment score).
- Backend tests: **40/40**.

The OpenAI provider is optional. Without `OPENAI_API_KEY` the backend runs the mock provider (`executionMode: "deterministic_fallback"`). Runtime dependency: the official `openai` SDK. The model cannot override retrieved values or ranking.

## Run locally

Backend (port **4617**):

```bash
cd backend
npm install
# optional: export OPENAI_API_KEY=...
npm test          # 40/40
npm start
```

Frontend (port **4627**):

```bash
cd frontend
npm install
npm run dev
```

Open `http://127.0.0.1:4627`. The desk proxies `/backend/*` to `http://127.0.0.1:4617` (`SIFTRA_BACKEND_URL` overrides).

Copy `backend/.env.example` to `backend/.env` if you want a local key file. `.env` files are gitignored.

## Deploy

Siftra is two programs. Deploy them separately, then point the desk at the API.

**Backend (Railway):** keep **Root Directory empty**. The root `package.json` is the Railpack entrypoint; it installs and starts `backend/` while leaving `.agents/skills/` in the image. Do not set Root Directory to `backend` or Binance lookups break.

Railway variables:

| Name | Value |
|---|---|
| `OPENAI_API_KEY` | your OpenAI key |
| `OPENAI_MODEL` | `gpt-5.6-terra` (optional) |

Do not set `PORT`. After deploy, `GET https://YOUR-RAILWAY-URL/health` must return JSON.

**Frontend (Vercel):** one project, Root Directory `frontend`, variable `SIFTRA_BACKEND_URL=https://YOUR-RAILWAY-URL`. Do not put `OPENAI_API_KEY` on Vercel.

Ask Aomi is optional and starts in public guest mode. Leave `NEXT_PUBLIC_AOMI_BASE_URL`, `NEXT_PUBLIC_AOMI_AGENT`, and `NEXT_PUBLIC_AOMI_API_KEY` empty (see `frontend/.env.example`). The desk then uses `https://aomi.chat` and `aomi/main` on Base and Ethereum. A wallet is connected in the Aomi sidebar only when a transaction needs a signature.

## API

`POST /investigate`

| Input | Body |
|---|---|
| Natural-language question | `{ "question": "What actually matters with BNB right now?" }` |
| EVM contract | `{ "question": "Investigate this token: 0x…", "token": "0x…" }` |
| Ticker such as PEPE | `{ "question": "What's happening with PEPE?" }` — never `{ "token": "PEPE" }` |
| Chosen ambiguous match | Original question plus `token: <contract>` |

Statuses: `completed`, `partial`, `failed`, `needs_clarification` (asset picker), `capability_limited` (wallet/news/etc. — no fake dashboard).

## Frontend

The desk renders the backend payload. It does not invent prices, findings, stages, or progress.

Result order: conclusion → what actually matters → ranked findings → evidence → market context → security → limitations.

LOW audit risk is never shown as SAFE.
