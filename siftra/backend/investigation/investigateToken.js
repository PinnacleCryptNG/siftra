// First Siftra investigation: token overview built from live Binance Agent OS data.
// Raw observations (values as retrieved) are kept separate from interpretations
// (heuristic statements derived from those values).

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

// First version: BNB on BSC only.
const SUPPORTED_TOKENS = {
  BNB: { chainId: "56" },
};

const KLINE_INTERVAL = "1h";
const KLINE_LIMIT = 24; // last ~24 hours of hourly candles

// Interpretation thresholds (heuristics, not financial signals)
const NOTABLE_MOVE_VS_WINDOW_AVG_PCT = 2;
const NEAR_EXTREME_PCT = 0.5;
const NOTABLE_CANDLE_VOLUME_RATIO = 2;

function newInvestigation(subject) {
  return {
    investigationId: `inv_${Date.now()}_${crypto.randomUUID().slice(0, 8)}`,
    subject,
    status: "pending",
    investigatedAt: new Date().toISOString(),
    evidence: [],
    observations: { raw: {}, interpretations: [] },
    limitations: [],
  };
}

function failed(investigation, reason, details = null) {
  return {
    ...investigation,
    status: "failed",
    error: { reason, details },
  };
}

export async function investigateToken(tokenSymbol) {
  const subject = String(tokenSymbol ?? "").trim().toUpperCase();
  const investigation = newInvestigation(subject);

  const supported = SUPPORTED_TOKENS[subject];
  if (!supported) {
    return failed(
      investigation,
      "unsupported_token",
      `Only ${Object.keys(SUPPORTED_TOKENS).join(", ")} is supported in this version.`,
    );
  }
  const { chainId } = supported;

  // 1-2. Search on BSC and resolve the native token's contract address.
  const search = await searchToken(subject, chainId);
  if (!search.ok) {
    return failed(investigation, "search_failed", search.error);
  }
  const hit = (search.data ?? []).find(
    (t) =>
      t.symbol === subject &&
      (t.tokenAddresses ?? []).some((a) => a.nativeAddressFlag === true),
  );
  if (!hit) {
    return failed(
      investigation,
      "token_not_resolved",
      `No native ${subject} token found in search results on chain ${chainId}.`,
    );
  }
  const contractAddress = hit.contractAddress;

  // 3-5 (+ security audit). Fetch everything else in parallel.
  const [meta, dynamic, kline, audit] = await Promise.all([
    getTokenMeta(chainId, contractAddress),
    getTokenDynamic(chainId, contractAddress),
    getTokenKline(chainId, contractAddress, KLINE_INTERVAL, KLINE_LIMIT),
    auditToken(chainId, contractAddress),
  ]);

  const ctx = (tool) => ({
    subject,
    chainId,
    contractAddress,
    source: "binance-web3",
    tool,
  });

  // 6. Normalize into evidence objects.
  const evidence = [];
  evidence.push(...normalizeSearchHit(hit, ctx("query-token-info:search")));
  if (meta.ok) evidence.push(...normalizeMeta(meta.data, ctx("query-token-info:meta")));
  if (dynamic.ok)
    evidence.push(...normalizeDynamic(dynamic.data, ctx("query-token-info:dynamic")));

  let candles = [];
  if (kline.ok) {
    const normalized = normalizeKline(
      kline.data,
      KLINE_INTERVAL,
      ctx("query-token-info:kline"),
    );
    candles = normalized.candles;
    evidence.push(...normalized.evidence);
  }
  if (audit.ok)
    evidence.push(...normalizeAudit(audit.audit, ctx("query-token-audit")));

  // 7. Observations: raw values first, then clearly-labeled interpretations.
  const raw = {};
  const interpretations = [];
  const limitations = [];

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

    // Interpretations — heuristics on the retrieved window, not raw data.
    if (averageClose !== null && latest.close !== null && averageClose !== 0) {
      const pctFromAvg = ((latest.close - averageClose) / averageClose) * 100;
      const notable = Math.abs(pctFromAvg) >= NOTABLE_MOVE_VS_WINDOW_AVG_PCT;
      interpretations.push({
        statement: notable
          ? `Latest price is ${pctFromAvg.toFixed(2)}% ${pctFromAvg > 0 ? "above" : "below"} the ${candles.length}-candle average close, which appears notable.`
          : `Latest price is within ${NOTABLE_MOVE_VS_WINDOW_AVG_PCT}% of the ${candles.length}-candle average close; the recent movement does not appear notable.`,
        basis: `latest close ${latest.close} vs average close ${averageClose?.toFixed(6)} over ${candles.length} x ${KLINE_INTERVAL} candles`,
        heuristic: `notable if |deviation| >= ${NOTABLE_MOVE_VS_WINDOW_AVG_PCT}%`,
      });

      if (Number.isFinite(windowHigh) && windowHigh !== 0) {
        const pctFromHigh = ((windowHigh - latest.close) / windowHigh) * 100;
        if (pctFromHigh <= NEAR_EXTREME_PCT) {
          interpretations.push({
            statement: `Latest price is within ${NEAR_EXTREME_PCT}% of the window high.`,
            basis: `latest close ${latest.close} vs window high ${windowHigh}`,
            heuristic: `near-extreme if within ${NEAR_EXTREME_PCT}%`,
          });
        }
      }
      if (Number.isFinite(windowLow) && windowLow !== 0) {
        const pctFromLow = ((latest.close - windowLow) / windowLow) * 100;
        if (pctFromLow <= NEAR_EXTREME_PCT) {
          interpretations.push({
            statement: `Latest price is within ${NEAR_EXTREME_PCT}% of the window low.`,
            basis: `latest close ${latest.close} vs window low ${windowLow}`,
            heuristic: `near-extreme if within ${NEAR_EXTREME_PCT}%`,
          });
        }
      }
    }

    if (
      averageVolume !== null &&
      averageVolume > 0 &&
      latest.volume !== null &&
      candles.length >= 2
    ) {
      const ratio = latest.volume / averageVolume;
      if (ratio >= NOTABLE_CANDLE_VOLUME_RATIO) {
        interpretations.push({
          statement: `Latest candle volume is ${ratio.toFixed(1)}x the window average, which appears notable.`,
          basis: `latest candle volume ${latest.volume} vs average ${averageVolume.toFixed(2)}`,
          heuristic: `notable if ratio >= ${NOTABLE_CANDLE_VOLUME_RATIO}x`,
        });
      }
      limitations.push(
        "The latest candle is still in progress; its volume and close are partial values.",
      );
    }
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

  const coreOk = dynamic.ok && meta.ok && kline.ok;
  return {
    ...investigation,
    status: coreOk ? "completed" : dynamic.ok ? "partial" : "failed",
    evidence,
    observations: { raw, interpretations },
    limitations,
  };
}
