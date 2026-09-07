"use client";

import type { RankedFinding, Signal } from "@/lib/types";
import { cn } from "cn";

function StatusMark({ status }: { status: string }) {
  const s = status.toLowerCase();
  const label = s === "confirmed" ? "Confirmed" : s === "weakened" ? "Weakened" : s === "rejected" ? "Rejected" : status;
  return (
    <span
      className={cn(
        "font-mono text-[10px] tracking-[0.14em] uppercase",
        s === "confirmed" && "text-teal-300/90",
        s === "weakened" && "text-amber-300/90",
        s === "rejected" && "text-muted-foreground",
      )}
    >
      {label}
    </span>
  );
}

function whyItMatters(finding: RankedFinding): string {
  const parts = [
    `This is a ${finding.status} ${finding.category ?? "investigation"} finding.`,
    "The attention priority ranks what an investigator should look at first.",
    "It is not an investment score, buy score, or risk score.",
  ];
  if (finding.scoreComponents) {
    const c = finding.scoreComponents;
    const bits = Object.entries(c)
      .filter(([, v]) => typeof v === "number")
      .map(([k, v]) => `${k} ${(v as number).toFixed(2)}`);
    if (bits.length) parts.push(`Ranking components from the backend: ${bits.join(", ")}.`);
  }
  return parts.join(" ");
}

export function FindingsList({
  findings,
  rejected,
  selectedId,
  onSelect,
}: {
  findings: RankedFinding[];
  rejected: Signal[];
  selectedId: string | null;
  onSelect: (id: string, evidenceIds: string[]) => void;
}) {
  return (
    <section className="space-y-3">
      <header>
        <p className="font-mono text-[11px] tracking-[0.18em] text-muted-foreground uppercase">
          2 · Ranked findings
        </p>
        <h2 className="mt-1 text-lg font-medium">What deserves attention</h2>
        <p className="mt-1 text-[12px] text-muted-foreground">
          Attention priority only. Not a buy, sell, long, short, or investment score.
        </p>
      </header>

      {findings.length === 0 ? (
        <p className="border border-border bg-card/30 px-3 py-3 text-[13px] text-muted-foreground">
          No findings crossed deterministic attention thresholds in this window.
          That is a valid outcome — it is not a fabricated “all clear.”
        </p>
      ) : (
        <ol className="space-y-2">
          {findings.map((finding) => {
            const active = selectedId === finding.id;
            return (
              <li key={finding.id}>
                <button
                  type="button"
                  onClick={() => onSelect(finding.id, finding.evidenceIds ?? [])}
                  className={cn(
                    "w-full border px-3 py-3 text-left transition-colors",
                    active
                      ? "border-foreground/40 bg-card"
                      : "border-border bg-card/40 hover:border-foreground/25",
                  )}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-[10px] text-muted-foreground">
                      #{finding.rank ?? "—"} · {finding.category}
                    </span>
                    <div className="flex items-center gap-3">
                      <StatusMark status={finding.status} />
                      {finding.confidence ? (
                        <span className="font-mono text-[10px] text-muted-foreground">
                          {finding.confidence}
                        </span>
                      ) : null}
                    </div>
                  </div>
                  <p className="mt-2 text-[13px] leading-5 text-foreground">{finding.statement}</p>
                  <div className="mt-3 flex flex-wrap items-baseline gap-x-4 gap-y-1">
                    <p className="font-mono text-[11px] text-muted-foreground">
                      Attention priority{" "}
                      <span className="text-foreground">
                        {typeof finding.attentionScore === "number"
                          ? finding.attentionScore.toFixed(3)
                          : "Unavailable"}
                      </span>
                    </p>
                    <p className="font-mono text-[11px] text-muted-foreground">
                      Evidence {(finding.evidenceIds ?? []).join(", ") || "Unavailable"}
                    </p>
                  </div>
                  <p className="mt-2 text-[12px] leading-5 text-muted-foreground">
                    <span className="text-foreground/80">Why it matters. </span>
                    {whyItMatters(finding)}
                  </p>
                </button>
              </li>
            );
          })}
        </ol>
      )}

      {rejected.length > 0 ? (
        <details className="border border-border bg-card/20 px-3 py-2">
          <summary className="cursor-pointer font-mono text-[11px] tracking-wide text-muted-foreground uppercase">
            Candidates that did not pass verification ({rejected.length})
          </summary>
          <ul className="mt-3 space-y-2">
            {rejected.map((signal) => (
              <li key={signal.id} className="text-[12px] leading-5">
                <StatusMark status={signal.status} />{" "}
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
