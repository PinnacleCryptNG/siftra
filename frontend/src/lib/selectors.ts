import type { Candle, Evidence, InvestigationResult, TokenIdentity } from "./types";

export function firstByMetric(
  evidence: Evidence[] | undefined,
  metric: string,
): Evidence | null {
  return evidence?.find((e) => e.metric === metric) ?? null;
}

export function evidenceById(
  evidence: Evidence[] | undefined,
  id: string,
): Evidence | null {
  return evidence?.find((e) => e.id === id) ?? null;
}

export function getCandles(result: InvestigationResult | null): Candle[] {
  const win = firstByMetric(result?.evidence, "recent_price_window");
  const raw = win?.supportingData?.candles;
  if (!Array.isArray(raw)) return [];
  return raw.filter((c) => c && typeof c === "object") as Candle[];
}

export function isAmbiguous(result: InvestigationResult | null): boolean {
  if (!result) return false;
  return (
    result.clarificationRequired === true ||
    result.assetResolutionStatus === "ambiguous" ||
    result.status === "needs_clarification"
  );
}

export function isCapabilityLimited(result: InvestigationResult | null): boolean {
  return result?.status === "capability_limited";
}

const NATIVE_PLACEHOLDER = /^0x[eE]{40}$/;
const CHAIN_NAMES: Record<string, string> = {
  "1": "Ethereum",
  "56": "BNB Smart Chain",
  "8453": "Base",
  CT_501: "Solana",
};

function isEvmAddress(value: unknown): boolean {
  return /^0x[a-fA-F0-9]{40}$/i.test(String(value ?? "").trim());
}

function firstText(...candidates: unknown[]): string | null {
  for (const value of candidates) {
    if (typeof value === "string" && value.trim() !== "") return value.trim();
  }
  return null;
}

function identityFromEvidence(evidence: Evidence[] | undefined): TokenIdentity | null {
  const list = evidence ?? [];
  const identityEv = list.find((e) => e.metric === "token_identity");
  const resolutionEv = list.find((e) => e.metric === "token_resolution");
  if (!identityEv && !resolutionEv) return null;

  const idSd = (identityEv?.supportingData ?? {}) as Record<string, unknown>;
  const resSd = (resolutionEv?.supportingData ?? {}) as Record<string, unknown>;
  const name = firstText(idSd.name, resSd.name);
  const symbolRaw = firstText(
    idSd.symbol,
    typeof identityEv?.currentValue === "string" && !isEvmAddress(identityEv.currentValue)
      ? identityEv.currentValue
      : null,
    resSd.symbol,
    resolutionEv?.subject && !isEvmAddress(resolutionEv.subject) ? resolutionEv.subject : null,
    identityEv?.subject && !isEvmAddress(identityEv.subject) ? identityEv.subject : null,
  );
  const symbol = symbolRaw ? symbolRaw.toUpperCase() : null;
  const chainId = firstText(
    identityEv?.chainId != null ? String(identityEv.chainId) : null,
    resolutionEv?.chainId != null ? String(resolutionEv.chainId) : null,
  );
  const network = firstText(idSd.chainName, chainId ? CHAIN_NAMES[chainId] : null);
  const native =
    idSd.nativeAddressFlag === true ||
    resSd.native === true ||
    NATIVE_PLACEHOLDER.test(String(identityEv?.contractAddress ?? "")) ||
    NATIVE_PLACEHOLDER.test(String(resolutionEv?.contractAddress ?? "")) ||
    NATIVE_PLACEHOLDER.test(String(resolutionEv?.currentValue ?? ""));
  const contractRaw = native
    ? null
    : firstText(
        identityEv?.contractAddress,
        resolutionEv?.contractAddress,
        typeof resolutionEv?.currentValue === "string" ? resolutionEv.currentValue : null,
      );
  const contractAddress =
    contractRaw && !NATIVE_PLACEHOLDER.test(contractRaw) ? contractRaw : null;

  if (!name && !symbol && !contractAddress && !network) return null;
  return { name, symbol, network, chainId, contractAddress, native };
}

function hasIdentityFields(identity: TokenIdentity | null | undefined): boolean {
  if (!identity) return false;
  return Boolean(
    identity.name || identity.symbol || identity.network || identity.contractAddress,
  );
}

// Structured identity only after a unique resolution. Ambiguous runs stay unresolved.
export function getResolvedIdentity(
  result: InvestigationResult | null,
): TokenIdentity | null {
  if (!result || isAmbiguous(result)) return null;
  if (hasIdentityFields(result.identity)) return result.identity ?? null;
  return identityFromEvidence(result.evidence);
}
