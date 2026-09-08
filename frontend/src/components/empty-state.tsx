const PRINCIPLES = [
  "Evidence before conclusions",
  "Movement ≠ signal",
  "Low audit risk ≠ safe",
  "Correlation ≠ causation",
  "Unknown ≠ failure",
  "No evidence ≠ fabricated answer",
];

const HOME_PRINCIPLES = [
  {
    eyebrow: "Live evidence",
    title: "Available Binance evidence",
    body: "Real evidence from available Binance capabilities.",
  },
  {
    eyebrow: "Verification first",
    title: "Evidence before findings",
    body: "Signals are verified before they become findings.",
  },
  {
    eyebrow: "What matters",
    title: "Attention, not noise",
    body: "Siftra prioritizes evidence that deserves attention.",
  },
  {
    eyebrow: "No overclaims",
    title: "Limits are stated",
    body: "When the evidence is insufficient, Siftra says so.",
  },
];

export function EmptyState() {
  return (
    <section className="max-w-[680px]">
      <p className="font-mono text-[11px] font-medium tracking-[0.22em] text-muted-foreground uppercase">
        Investigation desk
      </p>
      <h1 className="mt-4 font-medium tracking-[-0.03em] text-foreground">
        <span className="block text-[36px] leading-[1.18] min-[400px]:text-[40px] sm:hidden">
          Investigate crypto
          <br />
          assets before you act.
        </span>
        <span className="hidden text-[52px] leading-[1.08] sm:inline lg:text-[58px]">
          Investigate crypto assets
          <br />
          before you act.
        </span>
      </h1>
      <p className="mt-6 max-w-[620px] text-[15px] leading-7 text-muted-foreground sm:mt-7 sm:text-[18px] sm:leading-8">
        Ask a question. Siftra retrieves live evidence, verifies what actually
        matters, and tells you what can genuinely be concluded.
      </p>
    </section>
  );
}

export function HomePrinciples() {
  return (
    <ul className="mt-[min(26vh,11rem)] grid max-w-[920px] gap-0 sm:mt-28 lg:mt-[112px] lg:grid-cols-4">
      {HOME_PRINCIPLES.map((item, index) => (
        <li
          key={item.eyebrow}
          className={`py-5 lg:px-5 lg:py-0 ${index === 0 ? "lg:pl-0" : ""} ${
            index < HOME_PRINCIPLES.length - 1
              ? "border-b border-border/70 lg:border-b-0 lg:border-r"
              : ""
          }`}
        >
          <p className="font-mono text-[10px] tracking-[0.18em] text-muted-foreground uppercase">
            {item.eyebrow}
          </p>
          <p className="mt-3 text-[14px] leading-5 text-foreground">{item.title}</p>
          <p className="mt-1.5 max-w-[34ch] text-[13px] leading-5 text-muted-foreground">
            {item.body}
          </p>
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
