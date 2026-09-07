"use client";

import type { RankedFinding, Signal } from "@/lib/types";
import { confidenceColor, formatAttention, statusColor } from "@/lib/format";
import { cn } from "cn";

export function pickDominantFinding(findings: RankedFinding[]): RankedFinding | null {
  const confirmed = findings
    .filter((f) => f.status === "confirmed")
    .sort(
      (a, b) =>
        (b.attentionScore ?? 0) - (a.attentionScore ?? 0) ||
        (a.rank ?? 99) - (b.rank ?? 99),
    );
  return confirmed[0] ?? null;
}

function verificationNote(finding: RankedFinding, signals: Signal[]): string | null {
  const signal = signals.find((s) => s.id === finding.id);
  const rule = signal?.verification?.rule;
  if (!rule) return null;
  const measured = signal?.verification?.measuredValue;
  const measuredText =
    measured != null && measured !== ""
      ? ` Measured value: ${String(measured)}.`
      : "";
  return `Verified against ${rule}.${measuredText}`;
}

export function WhatMatters({
  findings,
  signals,
  selectedId,
  onSelect,
}: {
  findings: RankedFinding[];
  signals: Signal[];
  selectedId: string | null;
  onSelect: (id: string, evidenceIds: string[]) => void;
}) {
  const dominant = pickDominantFinding(findings);

  if (!dominant) {
    return (
      <section className="border border-border bg-card px-5 py-5">
        <p className="font-mono text-[10px] font-medium tracking-[0.18em] text-muted-foreground uppercase">
          2 · What actually matters
        </p>
        <h2 className="mt-3 font-mono text-[17px] font-semibold tracking-[0.1em] text-foreground">
          NO MATERIAL FINDINGS
        </h2>
        <p className="mt-2 max-w-2xl text-[14px] leading-6 text-muted-foreground">
          Available evidence does not indicate a significant dislocation requiring elevated attention.
        </p>
        {findings.some((f) => f.status === "weakened") ? (
          <p className="mt-3 text-[12px] leading-5 text-muted-foreground">
            Weaker signals may appear below as not confirmed. They are not treated as material findings.
          </p>
        ) : null}
      </section>
    );
  }

  const selected = selectedId === dominant.id;
  const note = verificationNote(dominant, signals);

  return (
    <section>
      <p className="mb-2 font-mono text-[10px] font-medium tracking-[0.18em] text-muted-foreground uppercase">
        2 · What actually matters
      </p>
      <button
        type="button"
        onClick={() => onSelect(dominant.id, dominant.evidenceIds ?? [])}
        className={cn(
          "w-full border px-5 py-5 text-left transition-colors",
          selected
            ? "border-foreground/35 bg-secondary/40"
            : "border-border bg-card hover:border-foreground/25",
        )}
      >
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[10px] tracking-[0.14em] uppercase">
          <span className={statusColor(dominant.status)}>{dominant.status}</span>
          {dominant.confidence ? (
            <span className={confidenceColor(dominant.confidence)}>
              {dominant.confidence} confidence
            </span>
          ) : null}
          <span className="text-foreground">
            Attention priority {formatAttention(dominant.attentionScore)}
          </span>
        </div>
        <p className="mt-3 text-[17px] leading-snug font-medium text-foreground sm:text-xl">
          {dominant.statement}
        </p>
        {note ? (
          <p className="mt-3 max-w-3xl text-[13px] leading-6 text-muted-foreground">
            <span className="font-mono text-[10px] tracking-[0.14em] text-foreground/70 uppercase">
              Why it matters{" "}
            </span>
            {note}
          </p>
        ) : null}
        <p className="mt-4 font-mono text-[10px] tracking-[0.14em] text-muted-foreground uppercase">
          Inspect supporting evidence
        </p>
      </button>
    </section>
  );
}
