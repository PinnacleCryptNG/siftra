# Siftra frontend

Investigation desk for the frozen Siftra backend. The UI does not invent
market data, scores, or stages. It posts to the existing
`POST /investigate` API and renders whatever the backend returns.

## Run

The backend must already be listening on `http://127.0.0.1:4617`.

```bash
cd frontend
npm install
npm run dev
```

The desk is served at `http://127.0.0.1:4627`. Browser calls go to
`/backend/investigate`, which Next.js rewrites to the live backend
(`SIFTRA_BACKEND_URL`, default `http://127.0.0.1:4617`). There is no
second investigation API.

## Payloads

| Input | Body sent |
|---|---|
| Natural-language question | `{ "question": "..." }` |
| EVM contract | `{ "question": "Investigate this token: 0x…", "token": "0x…" }` |
| Ticker such as PEPE | `{ "question": "PEPE" }` — never `{ "token": "PEPE" }` (the backend token field only accepts `BNB` or an EVM address) |
| Selected ambiguous match (EVM) | Original question plus `token: <contract>` |

## States

- Waiting: honest “request sent” — no simulated stages or fake metrics
- Ambiguous: asset picker only (`clarificationRequired` / `assetResolutionStatus: ambiguous`)
- Capability-limited: explanation only, no dashboard
- Result: conclusion → what actually matters → ranked findings → evidence → market context → security → limitations
