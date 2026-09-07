// Normalization of Binance Agent OS responses into Siftra evidence objects.
//
// Canonical evidence shape:
// {
//   subject, chainId, contractAddress, metric,
//   currentValue, comparisonValue, change,
//   timestamp, source, tool, supportingData, confidence
// }

export function toNumber(value) {
  if (value === null || value === undefined) return null;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string" && value.trim() !== "") {
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

export function makeEvidence({
  subject,
  chainId = null,
  contractAddress = null,
  metric,
  currentValue = null,
  comparisonValue = null,
  change = null,
  timestamp = new Date().toISOString(),
  source,
  tool,
  supportingData = null,
  confidence = "high",
}) {
  return {
    subject,
    chainId,
    contractAddress,
    metric,
    currentValue,
    comparisonValue,
    change,
    timestamp,
    source,
    tool,
    supportingData,
    confidence,
  };
}

// Kline row: [open, high, low, close, volume, timestamp_ms, count]
export function normalizeKlineRow(row) {
  if (!Array.isArray(row)) return null;
  const [open, high, low, close, volume, timestamp, count] = row;
  return {
    open: toNumber(open),
    high: toNumber(high),
    low: toNumber(low),
    close: toNumber(close),
    volume: toNumber(volume),
    timestamp: toNumber(timestamp),
    count: toNumber(count),
  };
}

// ctx = { subject, chainId, contractAddress, source, tool, timestamp }
export function normalizeDynamic(data, ctx) {
  const evidence = [];
  const base = { ...ctx };

  evidence.push(
    makeEvidence({
      ...base,
      metric: "price_usd",
      currentValue: toNumber(data.price),
      change: toNumber(data.percentChange24h),
      supportingData: {
        aggPrice: toNumber(data.aggPrice),
        priceHigh24h: toNumber(data.priceHigh24h),
        priceLow24h: toNumber(data.priceLow24h),
        percentChange5m: toNumber(data.percentChange5m),
        percentChange1h: toNumber(data.percentChange1h),
        percentChange4h: toNumber(data.percentChange4h),
      },
    }),
  );

  evidence.push(
    makeEvidence({
      ...base,
      metric: "volume_24h_usd",
      currentValue: toNumber(data.volume24h),
      supportingData: {
        buy: toNumber(data.volume24hBuy),
        sell: toNumber(data.volume24hSell),
        trades24h: toNumber(data.count24h),
      },
    }),
  );

  evidence.push(
    makeEvidence({
      ...base,
      metric: "liquidity_usd",
      currentValue: toNumber(data.liquidity),
    }),
  );

  evidence.push(
    makeEvidence({
      ...base,
      metric: "market_cap_usd",
      currentValue: toNumber(data.marketCap),
      supportingData: {
        fdv: toNumber(data.fdv),
        circulatingSupply: toNumber(data.circulatingSupply),
        totalSupply: toNumber(data.totalSupply),
      },
    }),
  );

  const holders = toNumber(data.holders);
  if (holders !== null) {
    evidence.push(
      makeEvidence({ ...base, metric: "holders", currentValue: holders }),
    );
  }

  return evidence;
}

// Search hit for the resolved token (holders is often present here when
// `dynamic` returns null for it).
export function normalizeSearchHit(hit, ctx) {
  const evidence = [];
  const holders = toNumber(hit.holders);
  if (holders !== null) {
    evidence.push(
      makeEvidence({
        ...ctx,
        metric: "holders",
        currentValue: holders,
        supportingData: {
          note: "holder count reported by token search endpoint",
          riskLevel: hit.riskLevel ?? null,
        },
      }),
    );
  }
  return evidence;
}

export function normalizeMeta(data, ctx) {
  return [
    makeEvidence({
      ...ctx,
      metric: "token_identity",
      currentValue: data.symbol ?? null,
      supportingData: {
        name: data.name ?? null,
        symbol: data.symbol ?? null,
        decimals: data.decimals ?? null,
        chainName: data.chainName ?? null,
        nativeAddressFlag: data.nativeAddressFlag ?? null,
        isWhitelist: data.auditInfo?.isWhitelist ?? null,
        isBlacklist: data.auditInfo?.isBlacklist ?? null,
        links: data.links ?? null,
        description: data.description ?? null,
      },
    }),
  ];
}

// rows: raw 2D kline arrays. Returns { candles, evidence }.
export function normalizeKline(rows, interval, ctx) {
  const candles = (rows ?? [])
    .map(normalizeKlineRow)
    .filter((c) => c !== null);

  if (candles.length === 0) return { candles, evidence: [] };

  const closes = candles.map((c) => c.close).filter((v) => v !== null);
  const latest = candles[candles.length - 1];
  const windowHigh = Math.max(...candles.map((c) => c.high ?? -Infinity));
  const windowLow = Math.min(...candles.map((c) => c.low ?? Infinity));
  const averageClose =
    closes.length > 0 ? closes.reduce((a, b) => a + b, 0) / closes.length : null;

  const changeVsAverage =
    averageClose !== null && latest.close !== null && averageClose !== 0
      ? ((latest.close - averageClose) / averageClose) * 100
      : null;

  const evidence = [
    makeEvidence({
      ...ctx,
      metric: "recent_price_window",
      currentValue: latest.close,
      comparisonValue: averageClose,
      change: changeVsAverage,
      supportingData: {
        interval,
        candleCount: candles.length,
        windowHigh: Number.isFinite(windowHigh) ? windowHigh : null,
        windowLow: Number.isFinite(windowLow) ? windowLow : null,
        windowStart: candles[0].timestamp,
        windowEnd: latest.timestamp,
        candles,
      },
    }),
  ];

  return { candles, evidence };
}

// audit: the `audit` object returned by the tokenAudit adapter.
export function normalizeAudit(audit, ctx) {
  if (!audit || audit.available !== true) return [];
  return [
    makeEvidence({
      ...ctx,
      metric: "security_audit",
      currentValue: audit.riskLevelEnum,
      supportingData: {
        riskLevel: audit.riskLevel,
        buyTax: toNumber(audit.buyTax),
        sellTax: toNumber(audit.sellTax),
        isVerified: audit.isVerified,
        hitRisks: audit.hitRisks,
        disclaimer: audit.disclaimer,
      },
    }),
  ];
}
