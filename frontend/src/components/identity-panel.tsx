import type { TokenIdentity } from "@/lib/types";

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-background px-3 py-2">
      <dt className="font-mono text-[10px] tracking-[0.12em] text-muted-foreground uppercase">
        {label}
      </dt>
      <dd className="mt-1 break-all font-mono text-[13px] text-foreground">{value}</dd>
    </div>
  );
}

export function IdentityPanel({ identity }: { identity: TokenIdentity }) {
  const rows: { label: string; value: string }[] = [];
  if (identity.name) rows.push({ label: "Name", value: identity.name });
  if (identity.symbol) rows.push({ label: "Symbol", value: identity.symbol });
  if (identity.network) rows.push({ label: "Network", value: identity.network });
  if (identity.native) {
    rows.push({ label: "Contract", value: "Native asset — no contract" });
  } else if (identity.contractAddress) {
    rows.push({ label: "Contract", value: identity.contractAddress });
  }

  if (rows.length === 0) return null;

  return (
    <section className="space-y-3">
      <header>
        <p className="font-mono text-[10px] font-medium tracking-[0.18em] text-muted-foreground uppercase">
          Identity
        </p>
        <h2 className="mt-1 text-base font-medium">Resolved from retrieved evidence</h2>
      </header>
      <dl className="grid grid-cols-1 gap-px overflow-hidden border border-border bg-border sm:grid-cols-2">
        {rows.map((row) => (
          <Row key={row.label} label={row.label} value={row.value} />
        ))}
      </dl>
    </section>
  );
}
