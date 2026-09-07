"use client";

import { useEffect, useState } from "react";

export function WaitingState({ startedAt }: { startedAt: number }) {
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    const id = window.setInterval(() => {
      setElapsed(Math.floor((Date.now() - startedAt) / 1000));
    }, 250);
    return () => window.clearInterval(id);
  }, [startedAt]);

  return (
    <section className="border border-border bg-card px-5 py-6">
      <p className="font-mono text-[10px] font-medium tracking-[0.18em] text-muted-foreground uppercase">
        Investigation in progress
      </p>
      <p className="mt-3 text-[15px] leading-relaxed text-foreground">
        Waiting for the backend to finish retrieving and verifying live evidence.
      </p>
      <p className="mt-2 max-w-2xl text-[13px] leading-6 text-muted-foreground">
        The investigation trace appears when the backend returns. Nothing is simulated while the request is in flight.
      </p>
      <p className="mt-4 font-mono text-[12px] tabular-nums text-muted-foreground">
        Elapsed {elapsed}s
      </p>
    </section>
  );
}
