"use client";

import { useEffect, useMemo, useState } from "react";
import { extractEvmAddress, isEvmAddress } from "@/lib/payload";

type ActivityKind = "done" | "active" | "pending";

type ActivityItem = {
  label: string;
  kind: ActivityKind;
};

type Props = {
  startedAt: number;
  query: string;
  contractAddress?: string | null;
};

const SHORT_SYMBOL = /^[A-Za-z][A-Za-z0-9]{1,10}$/;

function resolveSubject(query: string, contractAddress?: string | null) {
  const text = query.trim();
  const fromSelection =
    contractAddress && isEvmAddress(contractAddress) ? contractAddress : null;
  const contract = fromSelection ?? extractEvmAddress(text);
  const onlyAddress = isEvmAddress(text);
  const symbol = !onlyAddress && SHORT_SYMBOL.test(text) ? text.toUpperCase() : null;
  const question = onlyAddress || symbol ? null : text || null;
  return { contract, symbol, question };
}

function ActivityRow({
  item,
  last,
}: {
  item: ActivityItem;
  last: boolean;
}) {
  return (
    <li className="flex gap-3">
      <div className="flex w-4 shrink-0 flex-col items-center">
        {item.kind === "done" ? (
          <span
            className="mt-0.5 flex size-3.5 items-center justify-center font-mono text-[10px] leading-none text-foreground"
            aria-hidden
          >
            ✓
          </span>
        ) : item.kind === "active" ? (
          <span className="siftra-wait-pulse-dot mt-1 size-2 shrink-0 rounded-full bg-foreground" />
        ) : (
          <span className="mt-1 size-2 shrink-0 rounded-full border border-border" />
        )}
        {!last ? <span className="mt-1 w-px flex-1 bg-border" aria-hidden /> : null}
      </div>
      <p
        className={`pb-4 text-[13px] leading-5 ${
          item.kind === "pending" ? "text-muted-foreground" : "text-foreground"
        } ${last ? "pb-0" : ""}`}
      >
        {item.label}
        <span className="sr-only">
          {item.kind === "done"
            ? " — complete"
            : item.kind === "active"
              ? " — in progress"
              : " — pending"}
        </span>
      </p>
    </li>
  );
}

function EvidenceSkeleton() {
  return (
    <section aria-hidden>
      <p className="font-mono text-[10px] tracking-[0.18em] text-muted-foreground uppercase">
        Evidence
      </p>
      <p className="mt-1 text-[12px] text-muted-foreground">
        Placeholders only. No evidence has been returned yet.
      </p>
      <div className="mt-3 space-y-2">
        <div className="border border-border/80 bg-card/40 px-4 py-4">
          <div className="siftra-skeleton w-[58%]" />
          <div className="siftra-skeleton mt-2 w-[76%]" />
          <div className="siftra-skeleton mt-2 w-[34%]" />
        </div>
        <div className="border border-border/80 bg-card/40 px-4 py-4">
          <div className="siftra-skeleton w-[46%]" />
          <div className="siftra-skeleton mt-2 w-[62%]" />
        </div>
      </div>
    </section>
  );
}

export function WaitingState({ startedAt, query, contractAddress }: Props) {
  const [elapsed, setElapsed] = useState(0);
  const subject = useMemo(
    () => resolveSubject(query, contractAddress),
    [query, contractAddress],
  );

  useEffect(() => {
    const id = window.setInterval(() => {
      setElapsed(Math.floor((Date.now() - startedAt) / 1000));
    }, 250);
    return () => window.clearInterval(id);
  }, [startedAt]);

  const activity: ActivityItem[] = [
    { label: "Investigation initialized", kind: "done" },
    ...(subject.contract
      ? [{ label: "Contract submitted", kind: "done" as const }]
      : []),
    { label: "Waiting for evidence", kind: "active" },
    {
      label: "Findings will appear when evidence is available",
      kind: "pending",
    },
  ];

  const supporting = subject.contract
    ? "Scanning contract and assembling available evidence."
    : "Assembling available evidence.";

  return (
    <section className="siftra-wait mx-auto w-full min-w-0 max-w-[720px]">
      <p className="sr-only" role="status" aria-live="polite">
        Investigation in progress. Waiting for evidence.
      </p>

      <header>
        <p className="font-mono text-[10px] tracking-[0.18em] text-muted-foreground uppercase">
          Investigation in progress
        </p>
        <p className="mt-2 max-w-xl text-[15px] leading-6 text-foreground">
          {supporting}
        </p>
      </header>

      <article className="siftra-wait-scan mt-5 border border-border bg-card px-4 py-4 sm:px-5">
        <p className="font-mono text-[10px] tracking-[0.18em] text-muted-foreground uppercase">
          Investigating
        </p>
        {subject.symbol ? (
          <p className="mt-2 font-mono text-[20px] leading-7 tracking-[0.04em] text-foreground">
            {subject.symbol}
          </p>
        ) : null}
        {subject.question ? (
          <p className="mt-2 break-words text-[14px] leading-6 text-foreground">
            {subject.question}
          </p>
        ) : null}
        {subject.contract ? (
          <p className="mt-2 break-all font-mono text-[12px] leading-5 text-muted-foreground">
            {subject.contract}
          </p>
        ) : !subject.symbol && !subject.question ? (
          <p className="mt-2 text-[14px] text-muted-foreground">
            Submitted investigation
          </p>
        ) : null}
        <p className="mt-4 flex items-center gap-2 font-mono text-[10px] tracking-[0.14em] text-foreground uppercase">
          <span className="siftra-wait-pulse-dot size-1.5 shrink-0 rounded-full bg-foreground" />
          Waiting for evidence
        </p>
        <p className="mt-2 font-mono text-[11px] tabular-nums text-muted-foreground">
          Elapsed {elapsed}s
        </p>
      </article>

      <section className="mt-5 border border-border bg-card/30 px-4 py-4 sm:px-5">
        <p className="font-mono text-[10px] tracking-[0.18em] text-muted-foreground uppercase">
          Investigation activity
        </p>
        <ol className="mt-4">
          {activity.map((item, index) => (
            <ActivityRow
              key={item.label}
              item={item}
              last={index === activity.length - 1}
            />
          ))}
        </ol>
      </section>

      <div className="mt-5">
        <EvidenceSkeleton />
      </div>
    </section>
  );
}
