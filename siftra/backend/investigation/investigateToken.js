// Siftra staged investigation pipeline:
//   RECEIVED → PARSING → PLANNING → RETRIEVING → INVESTIGATING → VERIFYING → RANKING → COMPLETED
//
// Events record observable actions and tool usage only — no hidden reasoning
// or chain-of-thought is exposed. Raw observations (values as retrieved) are
// kept separate from interpretations (heuristic statements).

import {
  searchToken,
  getTokenMeta,
  getTokenDynamic,
  getTokenKline,
} from "../agent_os/tokenInfo.js";
import { auditToken } from "../agent_os/tokenAudit.js";
import {
  toNumber,
  normalizeDynamic,
  normalizeSearchHit,
  normalizeMeta,
  normalizeKline,
  normalizeAudit,
} from "./normalize.js";
import { buildInvestigationPlan } from "./planner.js";
import {
  buildSignalCandidates,
  verifySignals,
  rankFindings,
} from "./signals.js";

// First version: BNB on BSC only.
const SUPPORTED_TOKENS = {
  BNB: { chainId: "56", chainName: "BSC" },
};

const KLINE_INTERVAL = "1h";
const KLINE_LIMIT = 24; // last ~24 hours of hourly candles

// Interpretation thresholds (heuristics, not financial signals)
const NOTABLE_MOVE_VS_WINDOW_AVG_PCT = 2;
const NEAR_EXTREME_PCT = 0.5;
const NOTABLE_CANDLE_VOLUME_RATIO = 2;

export async function investigateToken(tokenSymbol) {
  const subject = String(tokenSymbol ?? "").trim().toUpperCase();
  const investigationId = `inv_${Date.now()}_${crypto.randomUUID().slice(0, 8)}`;
  const investigatedAt = new Date().toISOString();

  const events = [];
  const addEvent = (stage, message, opts = {}) => {
    const event = { stage, message, timestamp: new Date().toISOString() };
    if (opts.tool) event.tool = opts.tool;
    event.status = opts.status ?? "completed";
    events.push(event);
  };

  const result = (fields) => ({
    investigationId,
    subject,
    status: fields.status,
    events,
    plan: fields.plan ?? [],
    evidence: fields.evidence ?? [],
    signals: fields.signals ?? [],
    rankedFindings: fields.rankedFindings ?? [],
    observations: fields.observations ?? { raw: {}, interpretations: [] },
    limitations: fields.limitations ?? [],
    investigatedAt,
    ...(fields.error ? { error: fields.error } : {}),
  });

  // ── RECEIVED ──────────────────────────────────────────────────────────────
  addEvent("RECEIVED", `Investigation request received for "${subject}"`);

  // ── PARSING ───────────────────────────────────────────────────────────────
  addEvent("PARSING", "Identifying requested asset");
  const supported = SUPPORTED_TOKENS[subject];
  if (!supported) {
    addEvent("PARSING", `Token "${subject}" is not supported in this version`, {
      status: "failed",
    });
    return result({
      status: "failed",
      error: {
        reason: "unsupported_token",
        details: `Only ${Object.keys(SUPPORTED_TOKENS).join(", ")} is supported in this version.`,
      },
    });
  }
  const { chainId, chainName } = supported;
  addEvent(
    "PARSING",
    `Parsed subject ${subject}; target chain ${chainName} (chainId ${chainId})`,
  );

  // ── PLANNING ──────────────────────────────────────────────────────────────
  addEvent("PLANNING", "Building deterministic investigation plan");
  const plan = buildInvestigationPlan(subject, chainId, {
    interval: KLINE_INTERVAL,
    limit: KLINE_LIMIT,
  });
  addEvent("PLANNING", `Investigation plan ready with ${plan.length} tasks`);

  // ── RETRIEVING ────────────────────────────────────────────────────────────
  const search = await searchToken(subject, chainId);
  if (!search.ok) {
    addEvent("RETRIEVING", `Token search failed: ${search.error.message}`, {
      tool: "query-token-info:search",
      status: "failed",
    });
    return result({
      status: "failed",
      plan,
      error: { reason: "search_failed", details: search.error },
    });
  }
  const hit = (search.data ?? []).find(
    (t) =>
      t.symbol === subject &&
      (t.tokenAddresses ?? []).some((a) => a.nativeAddressFlag === true),
  );
  if (!hit) {
    addEvent(
      "RETRIEVING",
      `No native ${subject} token found on chain ${chainId}`,
      { tool: "query-token-info:search", status: "failed" },
    );
    return result({
      status: "failed",
      plan,
      error: {
        reason: "token_not_resolved",
        details: `No native ${subject} token found in search results on chain ${chainId}.`,
      },
    });
  }
  const contractAddress = hit.contractAddress;
  addEvent(
    "RETRIEVING",
    `Identified ${subject} as native token at ${contractAddress}`,
    { tool: "query-token-info:search" },
  );

  const [meta, dynamic, kline, audit] = await Promise.all([
    getTokenMeta(chainId, contractAddress),
    getTokenDynamic(chainId, contractAddress),
    getTokenKline(chainId, contractAddress, KLINE_INTERVAL, KLINE_LIMIT),
    auditToken(chainId, contractAddress),
  ]);

  addEvent(
    "RETRIEVING",
    meta.ok
      ? `Retrieved ${subject} metadata`
      : `Metadata retrieval failed: ${meta.error.message}`,
    { tool: "query-token-info:meta", status: meta.ok ? "completed" : "failed" },
  );
  addEvent(
    "RETRIEVING",
    dynamic.ok
      ? `Retrieved current ${subject} market data`
      : `Market data retrieval failed: ${dynamic.error.message}`,
    {
      tool: "query-token-info:dynamic",
      status: dynamic.ok ? "completed" : "failed",
    },
  );
  addEvent(
    "RETRIEVING",
    kline.ok
      ? `Retrieved recent ${subject} price history (${KLINE_LIMIT} x ${KLINE_INTERVAL} candles)`
      : `Price history retrieval failed: ${kline.error.message}`,
    {
      tool: "query-token-info:kline",
      status: kline.ok ? "completed" : "failed",
    },
  );
  addEvent(
    "RETRIEVING",
    audit.ok
      ? audit.audit.available
        ? `Retrieved ${subject} security audit`
        : `Security audit not available for ${subject}`
      : `Security audit request failed: ${audit.error.message}`,
    { tool: "query-token-audit", status: audit.ok ? "completed" : "failed" },
  );

  // ── INVESTIGATING ─────────────────────────────────────────────────────────
  addEvent("INVESTIGATING", "Normalizing retrieved data into evidence objects");

  const ctx = (tool) => ({
    subject,
    chainId,
    contractAddress,
    source: "binance-web3",
    tool,
  });

  const collected = [];
  collected.push(...normalizeSearchHit(hit, ctx("query-token-info:search")));
  if (meta.ok)
    collected.push(...normalizeMeta(meta.data, ctx("query-token-info:meta")));
  if (dynamic.ok)
    collected.push(
      ...normalizeDynamic(dynamic.data, ctx("query-token-info:dynamic")),
    );

  let candles = [];
  if (kline.ok) {
    const normalized = normalizeKline(
      kline.data,
      KLINE_INTERVAL,
      ctx("query-token-info:kline"),
    );
    candles = normalized.candles;
    collected.push(...normalized.evidence);
  }
  if (audit.ok)
    collected.push(...normalizeAudit(audit.audit, ctx("query-token-audit")));

  // Assign stable ids so signals stay traceable to evidence.
  const evidence = collected.map((e, i) => ({ id: `ev_${i + 1}`, ...e }));
  const idByMetric = {};
  for (const e of evidence) {
    if (!(e.metric in idByMetric)) idByMetric[e.metric] = e.id;
  }
  addEvent("INVESTIGATING", `Collected ${evidence.length} evidence objects`);

  // Observations: raw values first, then clearly-labeled interpretations.
  const raw = {};
  const interpretations = [];
  const limitations = [];
  const measurements = {};

  if (dynamic.ok) {
    const d = dynamic.data;
    raw.currentPriceUsd = toNumber(d.price);
    raw.percentChange24h = toNumber(d.percentChange24h);
    raw.volume24hUsd = toNumber(d.volume24h);
    raw.liquidityUsd = toNumber(d.liquidity);
    raw.marketCapUsd = toNumber(d.marketCap);
    raw.priceHigh24hUsd = toNumber(d.priceHigh24h);
    raw.priceLow24hUsd = toNumber(d.priceLow24h);
    raw.holders = toNumber(d.holders);
    measurements.change24hPct = raw.percentChange24h;
    if (raw.holders === null) {
      const searchHolders = toNumber(hit.holders);
      if (searchHolders !== null) {
        raw.holders = searchHolders;
        limitations.push(
          "Holder count was null in the dynamic endpoint; the value shown comes from the search endpoint instead.",
        );
      } else {
        limitations.push("Holder count is not available for this token.");
      }
    }
  } else {
    limitations.push(
      `Real-time market data unavailable: ${dynamic.error?.message ?? "unknown error"}.`,
    );
  }

  if (candles.length > 0) {
    const latest = candles[candles.length - 1];
    const closes = candles.map((c) => c.close).filter((v) => v !== null);
    const averageClose =
      closes.length > 0
        ? closes.reduce((a, b) => a + b, 0) / closes.length
        : null;
    const windowHigh = Math.max(...candles.map((c) => c.high ?? -Infinity));
    const windowLow = Math.min(...candles.map((c) => c.low ?? Infinity));
    const volumes = candles.map((c) => c.volume).filter((v) => v !== null);
    const averageVolume =
      volumes.length > 0
        ? volumes.reduce((a, b) => a + b, 0) / volumes.length
        : null;

    raw.recentWindow = {
      interval: KLINE_INTERVAL,
      candleCount: candles.length,
      latestCloseUsd: latest.close,
      averageCloseUsd: averageClose,
      windowHighUsd: Number.isFinite(windowHigh) ? windowHigh : null,
      windowLowUsd: Number.isFinite(windowLow) ? windowLow : null,
      averageCandleVolume: averageVolume,
      latestCandleVolume: latest.volume,
    };

    // Measurements for signal candidates (computed only from retrieved data).
    if (averageClose !== null && latest.close !== null && averageClose !== 0) {
      measurements.deviationFromAvgPct =
        ((latest.close - averageClose) / averageClose) * 100;
    }
    if (Number.isFinite(windowHigh) && windowHigh !== 0 && latest.close !== null) {
      measurements.pctBelowWindowHigh =
        ((windowHigh - latest.close) / windowHigh) * 100;
    }
    if (Number.isFinite(windowLow) && windowLow !== 0 && latest.close !== null) {
      measurements.pctAboveWindowLow =
        ((latest.close - windowLow) / windowLow) * 100;
    }
    if (
      Number.isFinite(windowHigh) &&
      Number.isFinite(windowLow) &&
      latest.close !== null &&
      latest.close !== 0
    ) {
      measurements.windowRangePct =
        ((windowHigh - windowLow) / latest.close) * 100;
    }
    // Volume context uses the last COMPLETED candle (the latest is in progress).
    if (candles.length >= 4) {
      const lastCompleted = candles[candles.length - 2];
      const priorVolumes = candles
        .slice(0, candles.length - 2)
        .map((c) => c.volume)
        .filter((v) => v !== null);
      const priorAverage =
        priorVolumes.length > 0
          ? priorVolumes.reduce((a, b) => a + b, 0) / priorVolumes.length
          : null;
      if (priorAverage !== null && priorAverage > 0 && lastCompleted.volume !== null) {
        measurements.lastCompletedVolumeRatio =
          lastCompleted.volume / priorAverage;
      }
    }

    // Interpretations — heuristics on the retrieved window, not raw data.
    if (measurements.deviationFromAvgPct !== undefined) {
      const pctFromAvg = measurements.deviationFromAvgPct;
      const notable = Math.abs(pctFromAvg) >= NOTABLE_MOVE_VS_WINDOW_AVG_PCT;
      interpretations.push({
        statement: notable
          ? `Latest price is ${pctFromAvg.toFixed(2)}% ${pctFromAvg > 0 ? "above" : "below"} the ${candles.length}-candle average close, which appears notable.`
          : `Latest price is within ${NOTABLE_MOVE_VS_WINDOW_AVG_PCT}% of the ${candles.length}-candle average close; the recent movement does not appear notable.`,
        basis: `latest close ${latest.close} vs average close ${averageClose?.toFixed(6)} over ${candles.length} x ${KLINE_INTERVAL} candles`,
        heuristic: `notable if |deviation| >= ${NOTABLE_MOVE_VS_WINDOW_AVG_PCT}%`,
      });
    }
    if (
      measurements.pctBelowWindowHigh !== undefined &&
      measurements.pctBelowWindowHigh <= NEAR_EXTREME_PCT
    ) {
      interpretations.push({
        statement: `Latest price is within ${NEAR_EXTREME_PCT}% of the window high.`,
        basis: `latest close ${latest.close} vs window high ${windowHigh}`,
        heuristic: `near-extreme if within ${NEAR_EXTREME_PCT}%`,
      });
    }
    if (
      measurements.pctAboveWindowLow !== undefined &&
      measurements.pctAboveWindowLow <= NEAR_EXTREME_PCT
    ) {
      interpretations.push({
        statement: `Latest price is within ${NEAR_EXTREME_PCT}% of the window low.`,
        basis: `latest close ${latest.close} vs window low ${windowLow}`,
        heuristic: `near-extreme if within ${NEAR_EXTREME_PCT}%`,
      });
    }
    if (
      measurements.lastCompletedVolumeRatio !== undefined &&
      measurements.lastCompletedVolumeRatio >= NOTABLE_CANDLE_VOLUME_RATIO
    ) {
      interpretations.push({
        statement: `Last completed candle volume is ${measurements.lastCompletedVolumeRatio.toFixed(1)}x the prior-window average, which appears notable.`,
        basis: `last completed candle volume vs average of prior candles`,
        heuristic: `notable if ratio >= ${NOTABLE_CANDLE_VOLUME_RATIO}x`,
      });
    }
    limitations.push(
      "The latest candle is still in progress; its volume and close are partial values.",
    );
  } else {
    limitations.push(
      `OHLCV window unavailable: ${kline.ok ? "empty response" : (kline.error?.message ?? "unknown error")}.`,
    );
  }

  if (!meta.ok) {
    limitations.push(
      `Token metadata unavailable: ${meta.error?.message ?? "unknown error"}.`,
    );
  }
  if (!audit.ok) {
    limitations.push(
      `Security audit request failed: ${audit.error?.message ?? "unknown error"}.`,
    );
  } else if (audit.audit.available !== true) {
    limitations.push(
      "Security audit is unavailable for this token (native chain coins are not auditable contracts).",
    );
  }

  const candidates = buildSignalCandidates(measurements, idByMetric);
  addEvent(
    "INVESTIGATING",
    `Generated ${candidates.length} signal candidates from evidence`,
  );

  // ── VERIFYING ─────────────────────────────────────────────────────────────
  addEvent(
    "VERIFYING",
    "Verifying signal candidates against deterministic thresholds",
  );
  const signals = verifySignals(candidates);
  const counts = { confirmed: 0, weakened: 0, rejected: 0 };
  for (const s of signals) counts[s.status] += 1;
  addEvent(
    "VERIFYING",
    `Verification complete: ${counts.confirmed} confirmed, ${counts.weakened} weakened, ${counts.rejected} rejected`,
  );

  // ── RANKING ───────────────────────────────────────────────────────────────
  addEvent("RANKING", "Scoring confirmed and weakened findings by attention priority");
  const rankedFindings = rankFindings(signals);
  addEvent("RANKING", `Ranked ${rankedFindings.length} findings`);

  // ── COMPLETED ─────────────────────────────────────────────────────────────
  const coreOk = dynamic.ok && meta.ok && kline.ok;
  const status = coreOk ? "completed" : dynamic.ok ? "partial" : "failed";
  addEvent(
    "COMPLETED",
    status === "completed"
      ? "Investigation completed"
      : `Investigation finished with status "${status}"`,
    { status: status === "failed" ? "failed" : "completed" },
  );

  return result({
    status,
    plan,
    evidence,
    signals,
    rankedFindings,
    observations: { raw, interpretations },
    limitations,
  });
}
