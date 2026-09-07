// Signal candidates, deterministic verification, and attention ranking.
//
// These are observability heuristics for an investigation agent — they are NOT
// investment signals, do not claim causality, and do not label anything
// bullish/bearish. The attention score prioritizes what a human investigator
// should look at first; it is not an investment score.

export const THRESHOLDS = {
  move24hPct: 3, // |24h change| considered material
  deviationFromAvgPct: 2, // |latest close vs window average close|
  nearExtremePct: 0.5, // distance from window high/low
  // Near-high/low is only a meaningful attention signal when the window range
  // itself is material. A sub-1% range (typical stablecoin) makes "near both
  // extremes" true of every print — reject rather than confirm.
  minRangePctForExtremes: 1, // 2 × nearExtremePct
  volumeSpikeRatio: 2, // completed-candle volume vs window average
};

// Verification bands:
//   gte/abs_gte checks — value >= threshold: confirmed;
//                        value >= threshold * WEAKEN_FACTOR: weakened; else rejected.
//   lte checks         — value <= threshold: confirmed;
//                        value <= threshold / WEAKEN_FACTOR: weakened; else rejected.
const WEAKEN_FACTOR = 0.5;

const CATEGORY_RELEVANCE = {
  Security: 0.9,
  Market: 0.8,
  Activity: 0.7,
  Ownership: 0.6,
  Context: 0.4,
};

// Fixed per-category noise penalty (volume-style metrics are noisier).
const CATEGORY_NOISE = {
  Security: 0.05,
  Market: 0.1,
  Ownership: 0.1,
  Activity: 0.2,
  Context: 0.2,
};

// measurements: numbers computed from live evidence (null/undefined = unavailable).
// evidenceIdsByMetric: metric name -> evidence id, for traceability.
export function buildSignalCandidates(measurements, evidenceIdsByMetric) {
  const m = measurements;
  const ids = evidenceIdsByMetric;
  const candidates = [];

  const add = (id, category, statement, evidenceIds, check) => {
    // Never fabricate: skip candidates whose underlying measurement is missing.
    if (!Number.isFinite(check.value)) return;
    candidates.push({
      id,
      category,
      statement,
      evidenceIds: evidenceIds.filter(Boolean),
      status: "candidate",
      check,
    });
  };

  add(
    "sig_24h_move",
    "Market",
    `Price changed materially (>= ${THRESHOLDS.move24hPct}%) over the last 24 hours`,
    [ids.price_usd],
    {
      mode: "abs_gte",
      value: m.change24hPct,
      threshold: THRESHOLDS.move24hPct,
      unit: "%",
    },
  );

  add(
    "sig_deviation_recent_avg",
    "Market",
    `Latest price deviates materially (>= ${THRESHOLDS.deviationFromAvgPct}%) from the recent-window average close`,
    [ids.recent_price_window, ids.price_usd],
    {
      mode: "abs_gte",
      value: m.deviationFromAvgPct,
      threshold: THRESHOLDS.deviationFromAvgPct,
      unit: "%",
    },
  );

  add(
    "sig_near_recent_high",
    "Market",
    `Latest price is near the recent window high (within ${THRESHOLDS.nearExtremePct}%)`,
    [ids.recent_price_window],
    {
      mode: "lte",
      value: m.pctBelowWindowHigh,
      threshold: THRESHOLDS.nearExtremePct,
      unit: "%",
      rangePct: m.windowRangePct,
      minRangePct: THRESHOLDS.minRangePctForExtremes,
    },
  );

  add(
    "sig_near_recent_low",
    "Market",
    `Latest price is near the recent window low (within ${THRESHOLDS.nearExtremePct}%)`,
    [ids.recent_price_window],
    {
      mode: "lte",
      value: m.pctAboveWindowLow,
      threshold: THRESHOLDS.nearExtremePct,
      unit: "%",
      rangePct: m.windowRangePct,
      minRangePct: THRESHOLDS.minRangePctForExtremes,
    },
  );

  add(
    "sig_volume_context",
    "Activity",
    `Last completed candle volume is elevated (>= ${THRESHOLDS.volumeSpikeRatio}x the window average)`,
    [ids.recent_price_window, ids.volume_24h_usd],
    {
      mode: "gte",
      value: m.lastCompletedVolumeRatio,
      threshold: THRESHOLDS.volumeSpikeRatio,
      unit: "x",
    },
  );

  return candidates;
}

function verdict({ mode, value, threshold, rangePct, minRangePct }) {
  if (
    Number.isFinite(rangePct) &&
    Number.isFinite(minRangePct) &&
    rangePct < minRangePct
  ) {
    return "rejected";
  }
  if (mode === "abs_gte" || mode === "gte") {
    const v = mode === "abs_gte" ? Math.abs(value) : value;
    if (v >= threshold) return "confirmed";
    if (v >= threshold * WEAKEN_FACTOR) return "weakened";
    return "rejected";
  }
  if (mode === "lte") {
    if (value <= threshold) return "confirmed";
    if (value <= threshold / WEAKEN_FACTOR) return "weakened";
    return "rejected";
  }
  return "rejected";
}

export function verifySignals(candidates) {
  return candidates.map((candidate) => {
    const status = verdict(candidate.check);
    return {
      ...candidate,
      status,
      verification: {
        rule:
          candidate.check.minRangePct != null &&
          Number.isFinite(candidate.check.rangePct) &&
          candidate.check.rangePct < candidate.check.minRangePct
            ? `window range ${candidate.check.rangePct.toFixed(4)}% < ${candidate.check.minRangePct}% (too tight for near-extreme)`
            : `${candidate.check.mode} ${candidate.check.threshold}${candidate.check.unit}`,
        measuredValue: candidate.check.value,
        outcome: status,
      },
    };
  });
}

// Normalized "strength": >= 1 means the check passed its threshold; capped at 3.
function strength({ mode, value, threshold }) {
  if (threshold <= 0) return 0;
  if (mode === "abs_gte") return Math.min(3, Math.abs(value) / threshold);
  if (mode === "gte") return Math.min(3, value / threshold);
  if (mode === "lte") return value <= 0 ? 3 : Math.min(3, threshold / value);
  return 0;
}

// Attention-priority ranking of confirmed/weakened signals (rejected excluded).
// score = relevance + magnitude + abnormality + corroboration + recency - uncertainty - noise
// normalized to 0..1. This is an attention priority, NOT an investment score.
export function rankFindings(signals) {
  const findings = signals
    .filter((s) => s.status === "confirmed" || s.status === "weakened")
    .map((s) => {
      const st = strength(s.check);
      const components = {
        relevance: CATEGORY_RELEVANCE[s.category] ?? 0.5,
        magnitude: Math.min(1, st / 2),
        abnormality: Math.min(1, Math.max(0, st - 1)),
        corroboration: Math.min(1, s.evidenceIds.length / 2),
        recency: 1, // all evidence was fetched live during this investigation
        uncertainty: s.status === "confirmed" ? 0 : 0.5,
        noise: CATEGORY_NOISE[s.category] ?? 0.15,
      };
      const rawScore =
        components.relevance +
        components.magnitude +
        components.abnormality +
        components.corroboration +
        components.recency -
        components.uncertainty -
        components.noise;
      const attentionScore =
        Math.round(Math.max(0, Math.min(1, rawScore / 5)) * 1000) / 1000;
      return {
        id: s.id,
        category: s.category,
        statement: s.statement,
        status: s.status,
        attentionScore,
        confidence: s.status === "confirmed" ? "HIGH" : "MEDIUM",
        evidenceIds: s.evidenceIds,
        scoreComponents: components,
      };
    });

  findings.sort((a, b) => b.attentionScore - a.attentionScore);
  return findings.map((f, i) => ({ ...f, rank: i + 1 }));
}
