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
    <section className="max-w-3xl space-y-6">
      <div className="space-y-3">
        <p className="font-mono text-[10px] font-medium tracking-[0.2em] text-muted-foreground uppercase">
          Investigation desk
        </p>
        <h1 className="text-[1.65rem] leading-snug font-semibold tracking-tight text-foreground sm:text-[2rem] sm:leading-[1.2]">
          Ask a question. Siftra retrieves evidence, verifies what actually matters, and tells you what can genuinely be concluded.
        </h1>
        <p className="max-w-2xl text-[15px] leading-relaxed text-muted-foreground">
          Not a chatbot and not a trading dashboard. Each run uses live Binance evidence. Type a question, a ticker, or a contract address above.
        </p>
      </div>

      <dl className="grid gap-px overflow-hidden border border-border bg-border sm:grid-cols-3">
        <div className="bg-background px-4 py-3">
          <dt className="font-mono text-[10px] tracking-[0.16em] text-muted-foreground uppercase">
            Live evidence
          </dt>
          <dd className="mt-1 text-[13px] leading-5 text-foreground">
            Market, history, and available audits — not model memory.
          </dd>
        </div>
        <div className="bg-background px-4 py-3">
          <dt className="font-mono text-[10px] tracking-[0.16em] text-muted-foreground uppercase">
            Verified first
          </dt>
          <dd className="mt-1 text-[13px] leading-5 text-foreground">
            Signals are checked against evidence before they become findings.
          </dd>
        </div>
        <div className="bg-background px-4 py-3">
          <dt className="font-mono text-[10px] tracking-[0.16em] text-muted-foreground uppercase">
            Honest limits
          </dt>
          <dd className="mt-1 text-[13px] leading-5 text-foreground">
            Ranked by attention. If the evidence is thin, Siftra says so.
          </dd>
        </div>
      </dl>
    </section>
  );
}

export function PrinciplesStrip() {
  return (
    <footer className="mt-auto border-t border-border">
      <div className="mx-auto max-w-[1400px] px-4 py-3 md:px-6">
        <p className="font-mono text-[10px] leading-5 tracking-[0.08em] text-muted-foreground uppercase">
          {PRINCIPLES.join("  ·  ")}
        </p>
      </div>
    </footer>
  );
}
