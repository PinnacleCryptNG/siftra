const PRINCIPLES = [
  "Evidence before conclusions",
  "Movement ≠ signal",
  "Low audit risk ≠ safe",
  "Correlation ≠ causation",
  "Unknown ≠ failure",
  "No evidence ≠ fabricated answer",
];

export function EmptyState() {
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-10 px-4 py-12 md:px-6 md:py-20">
      <div className="space-y-4">
        <p className="font-mono text-[11px] tracking-[0.22em] text-muted-foreground uppercase">
          Investigation desk
        </p>
        <h1 className="max-w-xl text-3xl leading-tight font-medium tracking-tight text-foreground md:text-4xl">
          Siftra investigates crypto assets before you act.
        </h1>
        <p className="max-w-xl text-[15px] leading-7 text-muted-foreground">
          Ask a question. Siftra retrieves live evidence, verifies signals, and
          tells you what actually deserves attention — including when the
          evidence isn&apos;t enough.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {[
          {
            k: "Live evidence only",
            v: "Market, metadata, history, and available contract audits from Binance Web3. Nothing is invented for the UI.",
          },
          {
            k: "Verification is authoritative",
            v: "Deterministic checks confirm, weaken, or reject candidates. The model cannot override those outcomes.",
          },
          {
            k: "Attention, not advice",
            v: "Ranked findings are investigator priority — not buy, sell, or risk scores.",
          },
          {
            k: "Ambiguity is shown, not guessed",
            v: "If several tokens match a ticker, Siftra asks which contract you mean.",
          },
        ].map((item) => (
          <div
            key={item.k}
            className="border border-border bg-card/50 px-4 py-3"
          >
            <p className="text-[13px] font-medium text-foreground">{item.k}</p>
            <p className="mt-1 text-[12px] leading-5 text-muted-foreground">{item.v}</p>
          </div>
        ))}
      </div>

      <ul className="flex flex-col gap-1.5 border-t border-border pt-6 font-mono text-[11px] tracking-wide text-muted-foreground">
        {PRINCIPLES.map((p) => (
          <li key={p} className="flex gap-2">
            <span className="text-foreground/50">→</span>
            {p}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function PrinciplesStrip() {
  return (
    <div className="hidden border-t border-border bg-card/30 px-6 py-2 lg:block">
      <p className="truncate font-mono text-[10px] tracking-[0.12em] text-muted-foreground uppercase">
        {PRINCIPLES.join("  ·  ")}
      </p>
    </div>
  );
}
