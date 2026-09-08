const PRINCIPLES = [
  "Evidence before conclusions",
  "Movement ≠ signal",
  "Low audit risk ≠ safe",
  "Correlation ≠ causation",
  "Unknown ≠ failure",
  "No evidence ≠ fabricated answer",
];

const HOME_META = [
  "Live evidence",
  "Deterministic verification",
  "No fabricated findings",
];

const HOME_RULES = [
  "Evidence first",
  "No unsupported causality",
  "Attention ≠ investment score",
  "Knows when it doesn't know",
];

export function EmptyState() {
  return (
    <section className="max-w-[640px]">
      <p className="font-mono text-[10px] tracking-[0.2em] text-muted-foreground uppercase">
        Investigation desk
      </p>
      <h1 className="mt-3 text-[28px] leading-[1.2] font-medium tracking-[-0.025em] text-foreground sm:text-[34px] sm:leading-[1.18]">
        Investigate crypto assets
        <br />
        before you act.
      </h1>
      <p className="mt-4 max-w-[540px] text-[14px] leading-6 text-muted-foreground sm:mt-5 sm:text-[15px] sm:leading-7">
        Ask a question or enter an asset. Siftra retrieves live Binance evidence
        and reports only what the evidence supports.
      </p>
    </section>
  );
}

export function HomeMeta() {
  return (
    <p className="mt-6 font-mono text-[10px] leading-5 tracking-[0.12em] text-muted-foreground uppercase">
      <span className="hidden sm:inline">{HOME_META.join("  ·  ")}</span>
      <span className="flex flex-col gap-1 sm:hidden">
        {HOME_META.map((item) => (
          <span key={item}>{item}</span>
        ))}
      </span>
    </p>
  );
}

export function HomePrinciples() {
  return (
    <ul className="mt-10 max-w-[720px]">
      {HOME_RULES.map((item, index) => (
        <li
          key={item}
          className={`py-4 font-mono text-[10px] tracking-[0.14em] text-muted-foreground uppercase sm:inline sm:border-0 sm:py-0 sm:tracking-[0.12em] ${
            index < HOME_RULES.length - 1
              ? "border-b border-border/60 sm:border-b-0"
              : ""
          }`}
        >
          <span className="hidden sm:inline">{index > 0 ? "  ·  " : ""}</span>
          {item}
        </li>
      ))}
    </ul>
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
