// Binance Agent OS adapter for the installed "query-token-audit" skill.
// That skill documents a single public HTTP endpoint (no CLI script), so this
// adapter calls it with Node's native fetch, using the documented headers.

const AUDIT_URL =
  "https://web3.binance.com/bapi/defi/v1/public/wallet-direct/security/token/audit";
const TIMEOUT_MS = 10_000;

const SOURCE = "binance-web3";
const TOOL = "query-token-audit";

// Headers documented in .agents/skills/query-token-audit/SKILL.md
const HEADERS = {
  "Content-Type": "application/json",
  source: "agent",
  "Accept-Encoding": "identity",
  "User-Agent": "binance-web3/1.4 (Skill)",
};

const DISCLAIMER =
  "This audit result is for reference only and does not constitute investment advice. Always conduct your own research.";

export async function auditToken(chainId, contractAddress) {
  const requestId = crypto.randomUUID();

  let res;
  let body;
  try {
    res = await fetch(AUDIT_URL, {
      method: "POST",
      headers: HEADERS,
      body: JSON.stringify({
        binanceChainId: chainId,
        contractAddress,
        requestId,
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    body = await res.json();
  } catch (err) {
    return {
      ok: false,
      source: SOURCE,
      tool: TOOL,
      error: { type: "network_error", message: err.message },
    };
  }

  if (!res.ok || body?.code !== "000000" || body?.success !== true) {
    return {
      ok: false,
      source: SOURCE,
      tool: TOOL,
      error: {
        type: "business_error",
        code: body?.code ?? String(res.status),
        message: body?.message || `HTTP ${res.status}`,
      },
    };
  }

  const d = body.data;

  // Per the skill docs, audit data is reliable ONLY when both flags are true.
  if (!(d?.hasResult === true && d?.isSupported === true)) {
    return {
      ok: true,
      source: SOURCE,
      tool: TOOL,
      audit: { available: false, reason: "audit_unavailable" },
    };
  }

  // Live API returns "MID" where docs say "MEDIUM" — normalize to MEDIUM.
  const riskLevelEnum = d.riskLevelEnum === "MID" ? "MEDIUM" : d.riskLevelEnum;

  const risks = (d.riskItems ?? []).flatMap((item) =>
    (item.details ?? []).map((detail) => ({
      category: item.id,
      title: detail.title,
      description: detail.description,
      isHit: detail.isHit === true,
      severity: detail.riskType, // "RISK" (critical) or "CAUTION" (warning)
    })),
  );

  return {
    ok: true,
    source: SOURCE,
    tool: TOOL,
    audit: {
      available: true,
      requestId: d.requestId,
      // LOW means "lower risk detected", never "safe" — see skill docs.
      riskLevel: d.riskLevel,
      riskLevelEnum,
      buyTax: d.extraInfo?.buyTax ?? null,
      sellTax: d.extraInfo?.sellTax ?? null,
      isVerified: d.extraInfo?.isVerified ?? null,
      hitRisks: risks.filter((r) => r.isHit),
      allChecks: risks,
      disclaimer: DISCLAIMER,
    },
  };
}
