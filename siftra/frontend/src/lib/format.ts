import type { Evidence } from "./types";

export const CHAIN_LABELS: Record<string, string> = {
  "1": "Ethereum",
  "56": "BNB Smart Chain",
  "8453": "Base",
  CT_501: "Solana",
};

export function isPresent(value: unknown): boolean {
  if (value === null || value === undefined) return false;
  if (typeof value === "string" && value.trim() === "") return false;
  if (typeof value === "number" && !Number.isFinite(value)) return false;
  return true;
}

export function unavailable(): "Unavailable" {
  return "Unavailable";
}

export function formatNumber(value: unknown, options?: Intl.NumberFormatOptions): string {
  if (!isPresent(value)) return unavailable();
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return unavailable();
  return new Intl.NumberFormat("en-US", options).format(n);
}

export function formatUsd(value: unknown, compact = false): string {
  if (!isPresent(value)) return unavailable();
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return unavailable();
  if (compact && Math.abs(n) >= 1_000) {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
      notation: "compact",
      maximumFractionDigits: 2,
    }).format(n);
  }
  const abs = Math.abs(n);
  const maximumFractionDigits = abs >= 1 ? 4 : abs >= 0.0001 ? 6 : 8;
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits,
  }).format(n);
}

export function formatPct(value: unknown): string {
  if (!isPresent(value)) return unavailable();
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return unavailable();
  const sign = n > 0 ? "+" : "";
  return `${sign}${n.toFixed(2)}%`;
}

export function formatInteger(value: unknown): string {
  if (!isPresent(value)) return unavailable();
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return unavailable();
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(n);
}

export function formatChain(chainId: unknown): string {
  if (!isPresent(chainId)) return unavailable();
  const id = String(chainId);
  return CHAIN_LABELS[id] ? `${CHAIN_LABELS[id]} (${id})` : `Chain ${id}`;
}

export function formatTime(iso: string | undefined): string {
  if (!iso) return unavailable();
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return unavailable();
  return d.toLocaleString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    month: "short",
    day: "numeric",
  });
}

export function formatAddress(address: unknown): string {
  if (!isPresent(address)) return unavailable();
  return String(address);
}

export function shortAddress(address: unknown): string {
  if (!isPresent(address)) return unavailable();
  const s = String(address);
  if (s.length <= 14) return s;
  return `${s.slice(0, 8)}…${s.slice(-6)}`;
}

export function evidenceValue(ev: Evidence | null | undefined): string {
  if (!ev) return unavailable();
  const metric = ev.metric ?? "";
  if (metric.includes("usd") || metric === "price_usd" || metric.endsWith("_usd")) {
    return formatUsd(ev.currentValue);
  }
  if (metric === "holders") return formatInteger(ev.currentValue);
  if (typeof ev.currentValue === "number") return formatNumber(ev.currentValue);
  if (typeof ev.currentValue === "string") return ev.currentValue || unavailable();
  if (ev.currentValue == null) return unavailable();
  try {
    return JSON.stringify(ev.currentValue);
  } catch {
    return unavailable();
  }
}

export function metricLabel(metric: string): string {
  return metric.replaceAll("_", " ");
}

export function formatAttention(value: unknown): string {
  if (!isPresent(value)) return unavailable();
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return unavailable();
  return n.toFixed(3);
}

export function statusColor(status?: string): string {
  const s = (status ?? "").toLowerCase();
  if (s === "confirmed") return "text-teal-300/90";
  if (s === "weakened") return "text-amber-300/90";
  if (s === "rejected" || s === "failed") return "text-rose-300/80";
  return "text-muted-foreground";
}

export function confidenceColor(confidence?: string): string {
  const c = (confidence ?? "").toUpperCase();
  if (c === "HIGH") return "text-teal-300/90";
  if (c === "MEDIUM") return "text-amber-200/90";
  if (c === "LOW") return "text-muted-foreground";
  return "text-muted-foreground";
}

export function formatEvidenceCurrent(ev: Evidence): string {
  const metric = ev.metric ?? "";
  if (
    metric === "price_usd" ||
    metric === "recent_price_window" ||
    metric.endsWith("_usd") ||
    metric.includes("price")
  ) {
    return formatUsd(ev.currentValue);
  }
  if (metric === "holders") return formatInteger(ev.currentValue);
  if (metric === "security_audit") {
    return isPresent(ev.currentValue) ? String(ev.currentValue) : unavailable();
  }
  return evidenceValue(ev);
}

export function formatEvidenceComparison(ev: Evidence): string {
  const metric = ev.metric ?? "";
  if (metric === "recent_price_window" || metric.includes("price") || metric.endsWith("_usd")) {
    return formatUsd(ev.comparisonValue);
  }
  if (typeof ev.comparisonValue === "number") return formatNumber(ev.comparisonValue);
  if (typeof ev.comparisonValue === "string") return ev.comparisonValue || unavailable();
  return unavailable();
}

export function formatVerification(rule?: string, measured?: unknown): string | null {
  if (!rule) return null;
  let readable = rule;
  if (rule.startsWith("lte ")) readable = `at most ${rule.slice(4)}`;
  else if (rule.startsWith("abs_gte ")) readable = `absolute value at least ${rule.slice(8)}`;
  else if (rule.startsWith("gte ")) readable = `at least ${rule.slice(4)}`;

  let measuredText = "";
  if (typeof measured === "number" && Number.isFinite(measured)) {
    const shown = Math.abs(measured) >= 100 ? formatNumber(measured) : measured.toFixed(2);
    measuredText = ` Measured ${shown}.`;
  } else if (isPresent(measured)) {
    measuredText = ` Measured ${String(measured)}.`;
  }
  return `Verification: ${readable}.${measuredText}`;
}
