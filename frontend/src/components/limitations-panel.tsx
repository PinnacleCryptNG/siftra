export function LimitationsPanel({ limitations }: { limitations: string[] }) {
  return (
    <section className="space-y-3">
      <header>
        <p className="font-mono text-[10px] font-medium tracking-[0.18em] text-muted-foreground uppercase">
          7 · Limitations
        </p>
        <h2 className="mt-1 text-lg font-medium">What this investigation cannot establish</h2>
        <p className="text-[12px] text-muted-foreground">
          Limitations are first-class. Unknown is not treated as failure, and it
          is not filled in with guesses.
        </p>
      </header>
      {limitations.length === 0 ? (
        <p className="text-[13px] text-muted-foreground">
          The backend did not attach additional limitations to this result.
        </p>
      ) : (
        <ul className="space-y-2">
          {limitations.map((item) => (
            <li
              key={item}
              className="border-l-2 border-foreground/30 bg-card/40 px-3 py-2 text-[13px] leading-6 text-foreground/90"
            >
              {item}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function MetadataPanel({
  items,
}: {
  items: { label: string; value: string }[];
}) {
  return (
    <details className="border border-border bg-card">
      <summary className="cursor-pointer list-none px-4 py-3 font-mono text-[10px] font-medium tracking-[0.18em] text-muted-foreground uppercase marker:content-none [&::-webkit-details-marker]:hidden">
        Investigation metadata
      </summary>
      <dl className="grid grid-cols-1 gap-px border-t border-border bg-border sm:grid-cols-2">
        {items.map((item) => (
          <div key={item.label} className="bg-background px-4 py-2">
            <dt className="font-mono text-[10px] tracking-wider text-muted-foreground uppercase">
              {item.label}
            </dt>
            <dd className="mt-1 break-all font-mono text-[12px]">{item.value}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}
