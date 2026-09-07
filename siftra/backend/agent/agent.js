// Siftra Agent Core orchestrator.
//
// Loop: understand objective → select tools → execute tools → evaluate evidence
//       → (more evidence?) → deterministic verification → ranking → final answer.
//
// The provider (LLM or mock) only *selects* registered application tools and
// interprets results. Tool execution goes exclusively through toolRegistry.
// The deterministic verification/ranking layer (investigation/signals.js)
// remains authoritative for signal classification and ranking — the provider
// can neither fabricate evidence nor override it.
//
// Events expose observable actions and concise reasons only — never
// chain-of-thought or hidden deliberation.

import { resolveProvider, normalizeProviderResult } from "./llmProvider.js";
import {
  executeTool as registryExecuteTool,
  getToolDefinitions,
  listToolNames,
} from "./toolRegistry.js";
import { createAgentState, addEvent, addEvidence } from "./agentState.js";
import {
  buildSignalCandidates,
  verifySignals,
  rankFindings,
} from "../investigation/signals.js";

const MAX_AGENT_ITERATIONS = 5;
const DEFAULT_CHAIN_ID = "56"; // BSC — Siftra's primary chain in this version

const SYSTEM_PROMPT = `You are Siftra, an AI Crypto Investigation Agent.
Your job is not to predict prices or provide investment advice. Your job is to investigate what deserves attention.
Follow: MONITOR → DETECT → INVESTIGATE → VERIFY → EXPLAIN → PRIORITISE.
Rules:
1. Evidence before conclusion.
2. Never fabricate market data (prices, volume, holders, liquidity, market cap, audits, timestamps, metadata).
3. Never claim causality without evidence.
4. Do not treat ordinary price movement as meaningful by default.
5. Request additional evidence when the current evidence is insufficient.
6. Stop investigating when evidence is sufficient.
7. Use only the registered Siftra tools provided to you; you have no shell, CLI, filesystem, or network access.
8. Base conclusions on retrieved evidence only; deterministic verification results are authoritative.
9. Respect limitations such as unavailable audits, and state them honestly.
10. Never expose hidden reasoning or chain-of-thought — only observable actions and concise reasons.
11. Do not provide investment advice.
12. If evidence does not indicate anything significant, say so clearly.`;

const EVM_ADDRESS = /0x[a-fA-F0-9]{40}/;

function extractAssetHint(question, tokenHint) {
  const hint = typeof tokenHint === "string" ? tokenHint.trim() : "";
  if (hint) return hint;
  const match = String(question ?? "").match(EVM_ADDRESS);
  return match ? match[0] : null;
}

const TOOL_TO_TASK = {
  search_token: "identify_asset",
  get_token_metadata: "retrieve_metadata",
  get_market_data: "retrieve_current_market",
  get_price_history: "retrieve_recent_history",
  audit_token: "retrieve_security_audit",
};

function buildRequest(phase, payload) {
  return {
    system: SYSTEM_PROMPT,
    messages: [{ role: "user", content: JSON.stringify({ phase, ...payload }) }],
    tools: getToolDefinitions(),
    responseFormat: "json",
  };
}

function safeJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    return {};
  }
}

function firstByMetric(evidence) {
  const map = {};
  for (const e of evidence) {
    if (!(e.metric in map)) map[e.metric] = e;
  }
  return map;
}

// Derive deterministic-verification measurements purely from collected evidence.
function computeMeasurements(byMetric) {
  const m = {};
  const price = byMetric.price_usd;
  if (price && Number.isFinite(price.change)) m.change24hPct = price.change;

  const win = byMetric.recent_price_window;
  if (win) {
    if (Number.isFinite(win.change)) m.deviationFromAvgPct = win.change;
    const latest = win.currentValue;
    const sd = win.supportingData ?? {};
    if (Number.isFinite(sd.windowHigh) && sd.windowHigh !== 0 && Number.isFinite(latest)) {
      m.pctBelowWindowHigh = ((sd.windowHigh - latest) / sd.windowHigh) * 100;
    }
    if (Number.isFinite(sd.windowLow) && sd.windowLow !== 0 && Number.isFinite(latest)) {
      m.pctAboveWindowLow = ((latest - sd.windowLow) / sd.windowLow) * 100;
    }
    const candles = Array.isArray(sd.candles) ? sd.candles : [];
    if (candles.length >= 4) {
      const lastCompleted = candles[candles.length - 2];
      const priorVolumes = candles
        .slice(0, candles.length - 2)
        .map((c) => c.volume)
        .filter((v) => Number.isFinite(v));
      const priorAverage =
        priorVolumes.length > 0
          ? priorVolumes.reduce((a, b) => a + b, 0) / priorVolumes.length
          : null;
      if (priorAverage !== null && priorAverage > 0 && Number.isFinite(lastCompleted.volume)) {
        m.lastCompletedVolumeRatio = lastCompleted.volume / priorAverage;
      }
    }
  }
  return m;
}

function buildRawObservations(byMetric) {
  const raw = {};
  if (byMetric.price_usd) {
    raw.currentPriceUsd = byMetric.price_usd.currentValue;
    raw.percentChange24h = byMetric.price_usd.change;
    raw.priceHigh24hUsd = byMetric.price_usd.supportingData?.priceHigh24h ?? null;
    raw.priceLow24hUsd = byMetric.price_usd.supportingData?.priceLow24h ?? null;
  }
  if (byMetric.volume_24h_usd) raw.volume24hUsd = byMetric.volume_24h_usd.currentValue;
  if (byMetric.liquidity_usd) raw.liquidityUsd = byMetric.liquidity_usd.currentValue;
  if (byMetric.market_cap_usd) raw.marketCapUsd = byMetric.market_cap_usd.currentValue;
  if (byMetric.holders) raw.holders = byMetric.holders.currentValue;
  if (byMetric.security_audit) {
    raw.securityRiskLevel = byMetric.security_audit.currentValue;
  }
  const win = byMetric.recent_price_window;
  if (win) {
    const sd = win.supportingData ?? {};
    raw.recentWindow = {
      interval: sd.interval ?? null,
      candleCount: sd.candleCount ?? null,
      latestCloseUsd: win.currentValue,
      averageCloseUsd: win.comparisonValue,
      windowHighUsd: sd.windowHigh ?? null,
      windowLowUsd: sd.windowLow ?? null,
    };
  }
  return raw;
}

export async function runAgentInvestigation(question, options = {}) {
  const {
    tokenHint = null,
    provider: injectedProvider = null,
    executeToolFn = registryExecuteTool,
    maxIterations = MAX_AGENT_ITERATIONS,
  } = options;

  // Token-only requests get the default investigation objective.
  const effectiveQuestion =
    typeof question === "string" && question.trim() !== ""
      ? question.trim()
      : tokenHint
        ? `What actually matters with ${String(tokenHint).toUpperCase()} right now?`
        : "";

  const resolved = injectedProvider
    ? {
        provider: injectedProvider,
        executionMode:
          injectedProvider.isRealLlm === true ? "llm" : "deterministic_fallback",
      }
    : resolveProvider();
  const provider = resolved.provider;

  const investigationId = `inv_${Date.now()}_${crypto.randomUUID().slice(0, 8)}`;
  const investigatedAt = new Date().toISOString();
  const state = createAgentState(effectiveQuestion);

  const result = (extra) => ({
    investigationId,
    subject: state.token,
    question: state.question,
    objective: state.objective,
    status: extra.status,
    executionMode: resolved.executionMode,
    provider: provider.name,
    iterations: state.iteration,
    events: state.investigationEvents,
    plan: extra.plan ?? [],
    toolCalls: state.toolCalls,
    evidence: state.evidence,
    signals: extra.signals ?? [],
    rankedFindings: extra.rankedFindings ?? [],
    observations: extra.observations ?? { raw: {}, interpretations: [] },
    answer: extra.answer ?? null,
    limitations: state.limitations,
    investigatedAt,
    ...(extra.error ? { error: extra.error } : {}),
  });

  // ── RECEIVED ──────────────────────────────────────────────────────────────
  addEvent(state, "RECEIVED", `Investigation request received: "${state.question}"`);
  if (!state.question) {
    return result({
      status: "failed",
      error: { reason: "missing_question", details: "No question or token provided." },
    });
  }

  // ── PARSING: understand objective ─────────────────────────────────────────
  addEvent(state, "PARSING", "Identifying requested asset and investigation objective");
  const objectiveRes = normalizeProviderResult(
    await provider.generate(
      buildRequest("objective", {
        question: state.question,
        tokenHint,
        defaultChainId: DEFAULT_CHAIN_ID,
      }),
    ),
  );
  const obj = safeJson(objectiveRes.text);
  state.objective = typeof obj.objective === "string" ? obj.objective : state.question;
  state.token = typeof obj.token === "string" && obj.token ? obj.token.toUpperCase() : null;
  if (!state.token) {
    const fallback = extractAssetHint(state.question, tokenHint);
    if (fallback) state.token = fallback.toUpperCase();
  }
  state.focus = typeof obj.focus === "string" ? obj.focus : "general";
  state.plannedSequence = Array.isArray(obj.sequence)
    ? obj.sequence.filter((name) => listToolNames().includes(name))
    : [];
  state.chainId = DEFAULT_CHAIN_ID;

  if (!state.token) {
    addEvent(state, "PARSING", "No investigable asset identified in the question", {
      status: "failed",
    });
    return result({
      status: "failed",
      error: {
        reason: "token_not_identified",
        details:
          "The question does not identify a token Siftra can investigate. Name a token symbol (e.g. BNB) or pass a token field.",
      },
    });
  }
  addEvent(
    state,
    "PARSING",
    `Identified subject ${state.token}; investigation focus "${state.focus}"${obj.reason ? ` — ${obj.reason}` : ""}`,
  );

  // ── PLANNING ──────────────────────────────────────────────────────────────
  addEvent(state, "PLANNING", `Objective: ${state.objective}`);
  const plan = state.plannedSequence.map((tool) => ({
    task: TOOL_TO_TASK[tool] ?? tool,
    tool,
  }));
  addEvent(
    state,
    "PLANNING",
    `Provider proposed tool sequence: ${state.plannedSequence.join(" → ") || "(none)"}`,
  );

  // ── RETRIEVING / INVESTIGATING loop ───────────────────────────────────────
  const attempted = [];
  const succeeded = new Set();
  const registeredTools = listToolNames();
  while (state.iteration < maxIterations) {
    state.iteration += 1;
    if (state.iteration > 1) {
      addEvent(state, "INVESTIGATING", "Evaluating whether additional evidence is needed");
    }

    const unusedTools = registeredTools.filter((name) => !succeeded.has(name));
    const selection = normalizeProviderResult(
      await provider.generate(
        buildRequest("select_tools", {
          objective: state.objective,
          focus: state.focus,
          token: state.token,
          chainId: state.chainId,
          contractAddress: state.contractAddress,
          sequence: state.plannedSequence,
          availableTools: registeredTools,
          unusedTools,
          attemptedTools: attempted,
          collectedMetrics: [...new Set(state.evidence.map((e) => e.metric))],
        }),
      ),
    );

    if (selection.toolCalls.length === 0) {
      const info = safeJson(selection.text);
      addEvent(
        state,
        "INVESTIGATING",
        info.sufficient
          ? `Evidence judged sufficient — ${info.reason ?? "no further tools requested"}`
          : `Evidence collection stopped — ${info.reason ?? "no further tools requested"}`,
      );
      break;
    }

    let executedThisRound = 0;
    for (const call of selection.toolCalls) {
      if (succeeded.has(call.name)) {
        addEvent(
          state,
          "RETRIEVING",
          `Skipped ${call.name} — already retrieved in this investigation`,
          { tool: call.name },
        );
        continue;
      }
      attempted.push(call.name);
      executedThisRound += 1;
      addEvent(
        state,
        "RETRIEVING",
        `Selected tool ${call.name}${call.reason ? ` — ${call.reason}` : ""}`,
        { tool: call.name, status: "started" },
      );
      const res = await executeToolFn(call.name, call.arguments ?? {}, {
        subject: state.token,
      });
      const evidenceIds = res.ok ? addEvidence(state, res.evidence) : [];
      state.toolCalls.push({
        iteration: state.iteration,
        tool: call.name,
        arguments: call.arguments ?? {},
        ok: res.ok === true,
        evidenceIds,
        ...(res.ok ? {} : { error: res.error }),
      });
      if (res.ok) succeeded.add(call.name);
      if (res.ok && res.resolution) {
        state.chainId = res.resolution.chainId;
        state.contractAddress = res.resolution.contractAddress;
        if (res.resolution.symbol) {
          state.token = String(res.resolution.symbol).toUpperCase();
        }
      }
      if (res.ok && res.info?.auditAvailable === false) {
        state.limitations.push(
          "Security audit is unavailable for this token (native chain coins are not auditable contracts).",
        );
      }
      addEvent(
        state,
        "RETRIEVING",
        res.ok
          ? `${call.name} returned ${evidenceIds.length} evidence object(s)`
          : `${call.name} rejected or failed: ${res.error?.message ?? "unknown error"}`,
        { tool: call.name, status: res.ok ? "completed" : "failed" },
      );
    }
    if (executedThisRound === 0) {
      addEvent(
        state,
        "INVESTIGATING",
        "No new tools requested; proceeding with collected evidence",
      );
      break;
    }
  }
  if (state.iteration >= maxIterations) {
    state.limitations.push(
      `Investigation stopped at the maximum of ${maxIterations} agent iterations; evidence may be incomplete.`,
    );
    addEvent(
      state,
      "INVESTIGATING",
      `Maximum agent iterations (${maxIterations}) reached; proceeding with collected evidence`,
    );
  }

  // ── INVESTIGATING: deterministic evidence processing ──────────────────────
  addEvent(state, "INVESTIGATING", `Collected ${state.evidence.length} evidence objects`);
  const byMetric = firstByMetric(state.evidence);
  const idByMetric = Object.fromEntries(
    Object.entries(byMetric).map(([metric, e]) => [metric, e.id]),
  );

  // Honest data-quality limitations derived from what was actually retrieved.
  if (byMetric.holders?.supportingData?.note) {
    state.limitations.push(
      "Holder count comes from the token search endpoint; the market data endpoint does not report holders for this token.",
    );
  }
  if (byMetric.recent_price_window) {
    state.limitations.push(
      "The latest candle is still in progress; its volume and close are partial values.",
    );
  }

  const measurements = computeMeasurements(byMetric);
  const candidates = buildSignalCandidates(measurements, idByMetric);
  addEvent(
    state,
    "INVESTIGATING",
    `Generated ${candidates.length} signal candidates from evidence`,
  );

  // ── VERIFYING (deterministic, authoritative) ──────────────────────────────
  addEvent(state, "VERIFYING", "Verifying signal candidates against deterministic thresholds");
  const signals = verifySignals(candidates);
  const counts = { confirmed: 0, weakened: 0, rejected: 0 };
  for (const s of signals) counts[s.status] += 1;
  addEvent(
    state,
    "VERIFYING",
    `Verification complete: ${counts.confirmed} confirmed, ${counts.weakened} weakened, ${counts.rejected} rejected`,
  );

  // ── RANKING (deterministic, authoritative) ────────────────────────────────
  addEvent(state, "RANKING", "Scoring confirmed and weakened findings by attention priority");
  const rankedFindings = rankFindings(signals);
  state.findings = rankedFindings;
  addEvent(state, "RANKING", `Ranked ${rankedFindings.length} findings`);

  // ── COMPLETED: final answer ───────────────────────────────────────────────
  const raw = buildRawObservations(byMetric);
  const anyToolFailed = state.toolCalls.some((c) => !c.ok);
  const resolvedOk = state.contractAddress !== null;
  const anyEvidence = state.evidence.length > 0;
  const status = !resolvedOk || !anyEvidence ? "failed" : anyToolFailed ? "partial" : "completed";

  let auditSummary = "";
  if (byMetric.security_audit) {
    const sd = byMetric.security_audit.supportingData ?? {};
    auditSummary =
      `Security audit risk level: ${byMetric.security_audit.currentValue} (${sd.hitRisks?.length ?? 0} flagged check(s)). ` +
      "A LOW risk level does not mean the token is safe; audit results are point-in-time snapshots.";
  }

  const finalRes = normalizeProviderResult(
    await provider.generate(
      buildRequest("final", {
        objective: state.objective,
        focus: state.focus,
        rankedFindings: rankedFindings.map(
          ({ rank, statement, status: s, confidence, evidenceIds }) => ({
            rank,
            statement,
            status: s,
            confidence,
            evidenceIds,
          }),
        ),
        observationsRaw: raw,
        auditSummary,
        limitations: state.limitations,
      }),
    ),
  );

  addEvent(
    state,
    "COMPLETED",
    status === "completed"
      ? "Investigation completed"
      : `Investigation finished with status "${status}"`,
    { status: status === "failed" ? "failed" : "completed" },
  );

  return result({
    status,
    plan,
    signals,
    rankedFindings,
    observations: { raw, interpretations: [] },
    answer: finalRes.text || null,
  });
}
