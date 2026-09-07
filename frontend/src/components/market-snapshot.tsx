import type { Evidence } from "@/lib/types";
import { firstByMetric } from "@/lib/selectors";
import {
  formatInteger,
  formatPct,
  formatUsd,
  isPresent,
} from "@/lib/format";

function Cell({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-background px-3 py-2">
      <p className="font-mono text-[10px] tracking-[0.12em] text-muted-foreground uppercase">
        {label}
      </p>
      <p className="mt-1 font-mono text-[13px] text-foreground">{value}</p>
    </div>
  );
}

export function MarketSnapshot({ evidence }: { evidence: Evidence[] }) {
  const price = firstByMetric(evidence, "price_usd");
  const volume = firstByMetric(evidence, "volume_24h_usd");
  const liquidity = firstByMetric(evidence, "liquidity_usd");
  const cap = firstByMetric(evidence, "market_cap_usd");
  const holders = firstByMetric(evidence, "holders");
  const window = firstByMetric(evidence, "recent_price_window");
  const sd = (price?.supportingData ?? {}) as Record<string, unknown>;
  const win = (window?.supportingData ?? {}) as Record<string, unknown>;

  const cells: { label: string; value: string }[] = [];
  if (price) {
    cells.push({ label: "Price", value: formatUsd(price.currentValue) });
    cells.push({ label: "24h change", value: formatPct(price.change) });
    if (isPresent(sd.priceHigh24h)) {
      cells.push({ label: "24h high", value: formatUsd(sd.priceHigh24h) });
    }
    if (isPresent(sd.priceLow24h)) {
      cells.push({ label: "24h low", value: formatUsd(sd.priceLow24h) });
    }
  }
  if (volume) cells.push({ label: "24h volume", value: formatUsd(volume.currentValue, true) });
  if (liquidity) cells.push({ label: "Liquidity", value: formatUsd(liquidity.currentValue, true) });
  if (cap) cells.push({ label: "Market cap", value: formatUsd(cap.currentValue, true) });
  if (holders) cells.push({ label: "Holders", value: formatInteger(holders.currentValue) });
  if (window && isPresent(win.windowHigh) && isPresent(win.windowLow)) {
    cells.push({
      label: "Window high / low",
      value: `${formatUsd(win.windowHigh)} / ${formatUsd(win.windowLow)}`,
    });
  }

  if (cells.length === 0) {
    return (
      <section className="space-y-2">
        <p className="font-mono text-[10px] font-medium tracking-[0.18em] text-muted-foreground uppercase">
          5 · Market context
        </p>
        <p className="text-[13px] text-muted-foreground">
          No market evidence was returned for this investigation.
        </p>
      </section>
    );
  }

  return (
    <section className="space-y-3">
      <header>
        <p className="font-mono text-[10px] font-medium tracking-[0.18em] text-muted-foreground uppercase">
          5 · Market context
        </p>
        <h2 className="mt-1 text-base font-medium">Supporting market values</h2>
        <p className="text-[12px] text-muted-foreground">
          Context only — not the investigation conclusion. Missing fields are omitted rather than zero-filled.
        </p>
      </header>
      <div className="grid grid-cols-2 gap-px overflow-hidden border border-border bg-border md:grid-cols-3">
        {cells.map((cell) => (
          <Cell key={cell.label} label={cell.label} value={cell.value} />
        ))}
      </div>
    </section>
  );
}
