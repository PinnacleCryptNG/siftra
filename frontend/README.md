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

## Ask Aomi

The desk can hand a finished investigation to Aomi. **Ask Aomi** opens a
drawer in public guest mode (`@aomi-labs/widget`). No API key and no wallet
are required to chat. Starter prompts send a real message: Base gas, a token
or wallet read, a simulated 1 USDC swap, and an approval-risk check. The
widget offers Base, then Ethereum. Wallet connect stays in the Aomi sidebar
and is only needed when a transaction must be signed.

Optional environment variables, left empty for guest mode:

```
NEXT_PUBLIC_AOMI_BASE_URL=
NEXT_PUBLIC_AOMI_AGENT=
NEXT_PUBLIC_AOMI_API_KEY=
```

See `.env.example`. Set `NEXT_PUBLIC_AOMI_BASE_URL` only for another Aomi
deployment, `NEXT_PUBLIC_AOMI_AGENT` for an agent other than `aomi/main`, and
`NEXT_PUBLIC_AOMI_API_KEY` only for a partner agent whose key may be public.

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
