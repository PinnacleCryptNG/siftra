"use client";

import type { Evidence } from "@/lib/types";
import { evidenceValue, formatPct, formatTime, metricLabel, unavailable } from "@/lib/format";
import { cn } from "cn";

export function EvidencePanel({
  evidence,
  highlightedIds,
}: {
  evidence: Evidence[];
  highlightedIds: string[];
}) {
  const highlight = new Set(highlightedIds);

  return (
    <section className="space-y-3">
      <header>
        <p className="font-mono text-[11px] tracking-[0.18em] text-muted-foreground uppercase">
          4 · Supporting evidence
        </p>
        <h2 className="mt-1 text-lg font-medium">Finding → evidence → source</h2>
        <p className="mt-1 text-[12px] text-muted-foreground">
          Select a finding to highlight its evidence IDs. Values are exactly as
          returned by the backend.
        </p>
      </header>

      {evidence.length === 0 ? (
        <p className="text-[13px] text-muted-foreground">No evidence objects were returned.</p>
      ) : (
        <ul className="space-y-2">
          {evidence.map((item, i) => {
            const id = item.id ?? `unidentified-${i}`;
            const active = highlight.has(id);
            return (
              <li
                key={id}
                id={`evidence-${id}`}
                className={cn(
                  "border px-3 py-3",
                  active ? "border-foreground/40 bg-card" : "border-border bg-card/30",
                )}
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="font-mono text-[11px] text-foreground">{id}</span>
                  <span className="font-mono text-[10px] tracking-wide text-muted-foreground uppercase">
                    {metricLabel(item.metric)}
                  </span>
                </div>
                <p className="mt-1 font-mono text-[13px] text-foreground">
                  {evidenceValue(item)}
                  {item.change != null ? (
                    <span className="ml-2 text-muted-foreground">{formatPct(item.change)}</span>
                  ) : null}
                </p>
                <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 font-mono text-[10px] text-muted-foreground">
                  <div>
                    Source <span className="text-foreground/80">{item.source || unavailable()}</span>
                  </div>
                  <div>
                    Tool <span className="text-foreground/80">{item.tool || unavailable()}</span>
                  </div>
                  <div>
                    Confidence{" "}
                    <span className="text-foreground/80">{item.confidence || unavailable()}</span>
                  </div>
                  <div>
                    Time <span className="text-foreground/80">{formatTime(item.timestamp)}</span>
                  </div>
                </dl>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
