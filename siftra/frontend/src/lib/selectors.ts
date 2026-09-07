import type { Candle, Evidence, InvestigationResult } from "./types";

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

export const EXAMPLE_PROMPTS = [
  "What actually matters with BNB right now?",
  "What's happening with PEPE?",
  "Why did this token pump? 0xf49725118cb0707b8706ffffe895f3ab16da7777",
  "Is this token safe to interact with? 0xf49725118cb0707b8706ffffe895f3ab16da7777",
] as const;
