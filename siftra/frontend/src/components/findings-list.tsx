"use client";

import type { RankedFinding, Signal } from "@/lib/types";
import {
  confidenceColor,
  formatAttention,
  statusColor,
} from "@/lib/format";
import { cn } from "cn";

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

export function FindingsList({
  findings,
  rejected,
  signals,
  selectedId,
  onSelect,
}: {
  findings: RankedFinding[];
  rejected: Signal[];
  signals: Signal[];
  selectedId: string | null;
  onSelect: (id: string, evidenceIds: string[]) => void;
}) {
  return (
    <section className="space-y-3">
      <header>
        <p className="font-mono text-[10px] font-medium tracking-[0.18em] text-muted-foreground uppercase">
          3 · Ranked findings
        </p>
        <h2 className="mt-1 text-lg font-medium">What deserves attention</h2>
        <p className="mt-1 text-[12px] text-muted-foreground">
          Attention priority only. Not a buy, sell, or investment score.
        </p>
      </header>

      {findings.length === 0 ? (
        <p className="border border-border bg-card px-4 py-4 text-[13px] leading-6 text-muted-foreground">
          No findings crossed deterministic attention thresholds in this window.
        </p>
      ) : (
        <ol className="space-y-2">
          {findings.map((finding) => {
            const active = selectedId === finding.id;
            const note = verificationNote(finding, signals);
            return (
              <li key={finding.id}>
                <button
                  type="button"
                  onClick={() => onSelect(finding.id, finding.evidenceIds ?? [])}
                  className={cn(
                    "w-full border px-4 py-3.5 text-left transition-colors",
                    active
                      ? "border-foreground/40 bg-card"
                      : "border-border bg-card/40 hover:border-foreground/25",
                  )}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-[10px] text-muted-foreground">
                      #{finding.rank ?? "—"} · {finding.category}
                    </span>
                    <div className="flex items-center gap-3 font-mono text-[10px] uppercase tracking-[0.12em]">
                      <span className={statusColor(finding.status)}>{finding.status}</span>
                      {finding.confidence ? (
                        <span className={confidenceColor(finding.confidence)}>
                          {finding.confidence}
                        </span>
                      ) : null}
                    </div>
                  </div>
                  <p className="mt-2 text-[14px] leading-6 text-foreground">
                    {finding.statement}
                  </p>
                  <p className="mt-3 font-mono text-[11px] text-muted-foreground">
                    Attention priority{" "}
                    <span className="text-foreground">
                      {formatAttention(finding.attentionScore)}
                    </span>
                  </p>
                  {note ? (
                    <p className="mt-2 text-[12px] leading-5 text-muted-foreground">
                      <span className="text-foreground/80">Why it matters. </span>
                      {note}
                    </p>
                  ) : null}
                </button>
              </li>
            );
          })}
        </ol>
      )}

      {rejected.length > 0 ? (
        <details className="border border-border bg-card/20 px-4 py-2">
          <summary className="cursor-pointer font-mono text-[11px] tracking-wide text-muted-foreground uppercase">
            Candidates that did not pass verification ({rejected.length})
          </summary>
          <ul className="mt-3 space-y-2">
            {rejected.map((signal) => (
              <li key={signal.id} className="text-[12px] leading-5">
                <span className={statusColor(signal.status)}>{signal.status}</span>{" "}
                <span className="text-foreground/80">{signal.statement}</span>
                {signal.verification?.rule ? (
                  <span className="mt-0.5 block font-mono text-[10px] text-muted-foreground">
                    {signal.verification.rule}
                    {signal.verification.measuredValue != null
                      ? ` · measured ${String(signal.verification.measuredValue)}`
                      : ""}
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </section>
  );
}
