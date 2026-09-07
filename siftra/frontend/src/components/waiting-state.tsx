"use client";

import { useEffect, useState } from "react";

const STAGES = [
  "RECEIVED",
  "PARSING",
  "PLANNING",
  "RETRIEVING",
  "INVESTIGATING",
  "VERIFYING",
  "RANKING",
  "COMPLETED",
];

export function WaitingState({ startedAt }: { startedAt: number }) {
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    const id = window.setInterval(() => {
      setElapsed(Math.floor((Date.now() - startedAt) / 1000));
    }, 250);
    return () => window.clearInterval(id);
  }, [startedAt]);

  return (
    <div className="border border-border bg-card/40 px-4 py-5">
      <p className="font-mono text-[11px] tracking-[0.18em] text-muted-foreground uppercase">
        Live investigation in progress
      </p>
      <p className="mt-2 text-[15px] text-foreground">
        Request sent to the Siftra backend. Waiting for live Binance evidence.
        Observable stages will appear when the investigation returns — they are
        not simulated here.
      </p>
      <p className="mt-2 font-mono text-[12px] text-muted-foreground">
        Elapsed {elapsed}s · no fabricated metrics while waiting
      </p>
      <ol className="mt-4 grid grid-cols-2 gap-x-4 gap-y-1 sm:grid-cols-4">
        {STAGES.map((stage) => (
          <li
            key={stage}
            className="font-mono text-[10px] tracking-wider text-muted-foreground/70"
          >
            {stage}
          </li>
        ))}
      </ol>
      <div className="mt-4 h-px overflow-hidden bg-border">
        <div className="h-full w-1/3 animate-pulse bg-foreground/40" />
      </div>
    </div>
  );
}
