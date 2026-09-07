"use client";

import type { Evidence, RankedFinding } from "@/lib/types";
import {
  confidenceColor,
  formatEvidenceComparison,
  formatEvidenceCurrent,
  formatPct,
  formatTime,
  isPresent,
  metricLabel,
  unavailable,
} from "@/lib/format";
import { cn } from "cn";

function changeLabel(metric: string): string {
  return metric === "recent_price_window" ? "Deviation" : "Change";
}

function comparisonLabel(metric: string): string {
  return metric === "recent_price_window" ? "Recent average" : "Comparison";
}

function EvidenceBlock({
  item,
  active,
}: {
  item: Evidence;
  active: boolean;
}) {
  const id = item.id ?? item.metric;
  return (
    <article
      id={item.id ? `evidence-${item.id}` : undefined}
      className={cn(
        "border px-4 py-4",
        active ? "border-foreground/40 bg-card" : "border-border bg-background",
      )}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="font-mono text-[10px] tracking-[0.16em] text-muted-foreground uppercase">
          {metricLabel(item.metric)}
        </p>
        {item.id ? (
          <p className="font-mono text-[10px] text-muted-foreground">{item.id}</p>
        ) : null}
      </div>

      <dl className="mt-3 grid gap-3 sm:grid-cols-3">
        <div>
          <dt className="font-mono text-[10px] tracking-[0.14em] text-muted-foreground uppercase">
            Current
          </dt>
          <dd className="mt-1 font-mono text-[13px] tabular-nums text-foreground">
            {formatEvidenceCurrent(item)}
          </dd>
        </div>
        {isPresent(item.comparisonValue) ? (
          <div>
            <dt className="font-mono text-[10px] tracking-[0.14em] text-muted-foreground uppercase">
              {comparisonLabel(item.metric)}
            </dt>
            <dd className="mt-1 font-mono text-[13px] tabular-nums text-foreground">
              {formatEvidenceComparison(item)}
            </dd>
          </div>
        ) : null}
        {item.change != null ? (
          <div>
            <dt className="font-mono text-[10px] tracking-[0.14em] text-muted-foreground uppercase">
              {changeLabel(item.metric)}
            </dt>
            <dd className="mt-1 font-mono text-[13px] tabular-nums text-foreground">
              {formatPct(item.change)}
            </dd>
          </div>
        ) : null}
      </dl>

      <div className="mt-4 border-t border-border pt-3">
        <p className="font-mono text-[10px] tracking-[0.16em] text-muted-foreground uppercase">
          Source
        </p>
        <p className="mt-1 text-[13px] text-foreground">{item.source || unavailable()}</p>
        {item.tool ? (
          <p className="mt-0.5 font-mono text-[10px] text-muted-foreground">{item.tool}</p>
        ) : null}
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 font-mono text-[10px] uppercase tracking-[0.12em]">
          {item.confidence ? (
            <span className={confidenceColor(item.confidence)}>
              {item.confidence} confidence
            </span>
          ) : null}
          <span className="text-muted-foreground">{formatTime(item.timestamp)}</span>
        </div>
      </div>
    </article>
  );
}

export function EvidencePanel({
  evidence,
  findings,
  selectedFindingId,
}: {
  evidence: Evidence[];
  findings: RankedFinding[];
  selectedFindingId: string | null;
}) {
  const selected = findings.find((f) => f.id === selectedFindingId) ?? null;
  const linkedIds = new Set(selected?.evidenceIds ?? []);
  const linked = selected
    ? evidence.filter((item) => item.id && linkedIds.has(item.id))
    : [];
  const rest = selected
    ? evidence.filter((item) => !item.id || !linkedIds.has(item.id))
    : evidence;

  return (
    <section id="evidence-panel" className="space-y-3">
      <header>
        <p className="font-mono text-[10px] font-medium tracking-[0.18em] text-muted-foreground uppercase">
          4 · Supporting evidence
        </p>
        <h2 className="mt-1 text-lg font-medium">Finding → evidence → source</h2>
      </header>

      {evidence.length === 0 ? (
        <p className="border border-border bg-card px-4 py-5 text-[13px] text-muted-foreground">
          No evidence objects were returned.
        </p>
      ) : selected ? (
        <div className="space-y-3">
          <div className="border border-border bg-card px-4 py-3">
            <p className="font-mono text-[10px] tracking-[0.16em] text-muted-foreground uppercase">
              Finding
            </p>
            <p className="mt-2 text-[14px] leading-6 text-foreground">{selected.statement}</p>
          </div>
          <p className="px-1 font-mono text-[10px] tracking-[0.2em] text-muted-foreground uppercase">
            ↓ Evidence
          </p>
          {linked.length > 0 ? (
            linked.map((item, i) => (
              <EvidenceBlock key={item.id ?? `${item.metric}-${i}`} item={item} active />
            ))
          ) : (
            <p className="border border-dashed border-border px-4 py-4 text-[13px] text-muted-foreground">
              This finding has no linked evidence items.
            </p>
          )}
          <p className="px-1 font-mono text-[10px] tracking-[0.2em] text-muted-foreground uppercase">
            ↓ Source is listed on each evidence item
          </p>
        </div>
      ) : (
        <p className="text-[13px] text-muted-foreground">
          Select a finding to inspect its supporting evidence.
        </p>
      )}

      {rest.length > 0 ? (
        <details className="mt-2">
          <summary className="cursor-pointer font-mono text-[10px] tracking-[0.16em] text-muted-foreground uppercase">
            Other evidence · {rest.length}
          </summary>
          <div className="mt-3 space-y-3">
            {rest.map((item, i) => (
              <EvidenceBlock
                key={item.id ?? `${item.metric}-${i}`}
                item={item}
                active={false}
              />
            ))}
          </div>
        </details>
      ) : null}
    </section>
  );
}
