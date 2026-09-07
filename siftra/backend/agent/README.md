# Siftra Agent Core

Provider-agnostic agent layer for Siftra, the AI crypto investigation agent.
Siftra **investigates** rather than answers: it decides what evidence is needed,
retrieves it through safe application tools, evaluates it, verifies findings
deterministically, ranks what matters, and explains the result with full
evidence traceability.

## Architecture

```
POST /investigate { question }        POST /investigate { token }
            │                                    │
            ▼                                    ▼
   agent/agent.js (orchestrator)      investigation/investigateToken.js
            │                             (legacy deterministic engine,
            │                              preserved unchanged)
   ┌────────┴─────────┐
   ▼                  ▼
agent/llmProvider.js  agent/toolRegistry.js
(provider interface)  (5 safe application tools)
   │                  │
   ▼                  ▼
providers/mockProvider.js   agent_os/tokenInfo.js + tokenAudit.js
(deterministic fallback)    (Binance Agent OS skill adapters)
                                 │
                                 ▼
                     investigation/normalize.js (evidence objects)
                                 │
                                 ▼
                     investigation/signals.js
                     (deterministic verification + ranking — AUTHORITATIVE)
```

## Provider interface (`llmProvider.js`)

A provider is any object with `name`, `isRealLlm`, and:

```js
async generate({ system, messages, tools, responseFormat })
  → { text, toolCalls: [{ id, name, arguments, reason }], usage }
```

`resolveProvider()` selects the provider. With no LLM configured it returns the
mock provider and `executionMode: "deterministic_fallback"`. It checks for known
API-key **names** only; values are never read into results or logs.

## Mock provider (`providers/mockProvider.js`)

A deterministic development fallback — **not an AI model**, and never presented
as one. It uses fixed keyword rules to classify the question focus
(security / market / general) and proposes a fixed tool sequence per focus:

- market: `search_token → get_market_data → get_price_history`
- security: `search_token → get_token_metadata → audit_token`
- general: all five tools

Its final "answer" is a template assembled from real retrieved values, prefixed
`Deterministic fallback summary (mock provider — no LLM configured)`.

## Tool registry (`toolRegistry.js`)

The only surface any provider can act through:

| Tool | Wraps | Evidence produced |
|---|---|---|
| `search_token` | `tokenInfo.searchToken` | `token_resolution`, `holders` |
| `get_token_metadata` | `tokenInfo.getTokenMeta` | `token_identity` |
| `get_market_data` | `tokenInfo.getTokenDynamic` | `price_usd`, `volume_24h_usd`, `liquidity_usd`, `market_cap_usd`, `holders` |
| `get_price_history` | `tokenInfo.getTokenKline` | `recent_price_window` (with candles) |
| `audit_token` | `tokenAudit.auditToken` | `security_audit` (when available) |

Every definition has `name`, `description`, `inputSchema`, `execute`. Providers
receive definitions only (no functions). `executeTool()` rejects unknown tool
names (`unknown_tool`) and schema-violating arguments (`invalid_arguments`), and
wraps adapter failures as structured errors. Binance API logic lives solely in
`agent_os/` — the registry never duplicates it.

## Agent state (`agentState.js`)

A plain serializable object:

```js
{ question, objective, token, chainId, contractAddress, focus,
  toolCalls, evidence, findings, investigationEvents, iteration,
  status, limitations }
```

Evidence gets stable sequential ids (`ev_1`, `ev_2`, …). Signals, ranked
findings, and tool calls all reference those ids, so every conclusion is
traceable to the exact evidence behind it. No database, no state libraries.

## Investigation loop (`agent.js`)

1. RECEIVED — question accepted (token-only input gets the default objective
   `"What actually matters with <TOKEN> right now?"`).
2. PARSING — provider identifies the asset and objective.
3. PLANNING — provider proposes a tool sequence (recorded as data in `plan`).
4. RETRIEVING — selected tools execute through the registry; evidence is
   accumulated with ids.
5. INVESTIGATING — provider evaluates whether more evidence is needed; the loop
   repeats up to **5 iterations** max.
6. VERIFYING — deterministic thresholds confirm/weaken/reject signal candidates
   (`investigation/signals.js`, unchanged and authoritative).
7. RANKING — deterministic attention-priority scoring (not an investment score).
8. COMPLETED — provider composes the final explanation from verified findings.

The provider may investigate and interpret; it cannot fabricate evidence,
override retrieved values, or influence verification/ranking outcomes. Events
expose observable actions and concise reasons only — never chain-of-thought.

## Deterministic fallback

With no LLM configured the backend runs fully on the mock provider. Results are
labeled `executionMode: "deterministic_fallback"` and `provider: "mock"`, and
the answer text says so explicitly. Nothing ever claims an LLM made a decision.

## Real LLM provider (OpenAI)

`providers/openaiProvider.js` implements the provider contract with the
official `openai` SDK (chat completions + native tool calling):

- Selected automatically by `resolveProvider()` when `OPENAI_API_KEY` is set;
  without it Siftra keeps running on the mock (`deterministic_fallback`).
- Model: `OPENAI_MODEL` env var, default `gpt-5.6-terra`.
- Tool selection uses OpenAI function calling restricted to the 5 registry
  definitions; objective/sufficiency phases use JSON output; the final answer
  is plain text.
- The API key is read lazily inside the client only — never stored on the
  provider instance, never logged, never present in responses.

To add another provider (e.g. Anthropic): implement the same `generate()`
contract in `providers/`, set `isRealLlm = true`, and add a key check in
`resolveProvider()`. Nothing else changes.

## Security boundaries

- **No shell access for the model — ever.** Providers see tool definitions and
  return tool-call requests; execution happens only inside `executeTool()`,
  which is a closed allowlist of five plain JS functions. There is no code
  path from a provider response to `child_process`, the Binance CLI, the
  filesystem, or arbitrary network calls.
- Unknown tools and invalid/extra arguments are rejected before any adapter runs.
- API keys are detected by name only and never echoed.
- The deterministic verification/ranking layer is authoritative: model output
  cannot create, alter, or re-rank evidence-backed findings.
- Audit results are reported with the mandatory "not investment advice" framing,
  and LOW risk is never described as "safe".

Why no direct shell/CLI access: a model that can run commands can exfiltrate
keys, move funds via authenticated CLIs, or corrupt the host. Constraining it
to typed, validated, read-only application tools makes the worst-case outcome
of a bad model decision a useless API call.
