"use client";

import type { AssetMatch } from "@/lib/types";
import {
  formatChain,
  formatInteger,
  formatUsd,
  unavailable,
} from "@/lib/format";
import { Button } from "@/components/ui/button";

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="font-mono text-[10px] tracking-[0.12em] text-muted-foreground uppercase">
        {label}
      </dt>
      <dd className="break-all font-mono text-[12px] leading-5 text-foreground">{value}</dd>
    </div>
  );
}

export function AmbiguityPicker({
  subject,
  matches,
  onSelect,
}: {
  subject?: string | null;
  matches: AssetMatch[];
  onSelect: (match: AssetMatch) => void;
}) {
  const label = subject
    ? `Which ${subject} are you investigating?`
    : "Which asset are you investigating?";

  return (
    <div className="space-y-4">
      <div>
        <p className="font-mono text-[10px] font-medium tracking-[0.18em] text-muted-foreground uppercase">
          Asset resolution required
        </p>
        <h2 className="mt-1 text-xl font-medium tracking-tight">{label}</h2>
        <p className="mt-2 max-w-2xl text-[13px] leading-6 text-muted-foreground">
          Multiple tokens matched this query. Siftra will not guess which contract you mean. Select one to continue the investigation.
        </p>
      </div>
      <ul className="grid gap-3 md:grid-cols-2">
        {matches.map((match, i) => {
          const addr = match.contractAddress ?? "";
          return (
            <li
              key={`${addr}-${i}`}
              className="flex flex-col gap-3 border border-border bg-card p-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[15px] font-medium text-foreground">
                    {match.name || unavailable()}
                  </p>
                  <p className="mt-0.5 font-mono text-[13px] text-muted-foreground">
                    {match.symbol || unavailable()}
                  </p>
                </div>
                <span className="shrink-0 font-mono text-[10px] tracking-wider text-muted-foreground uppercase">
                  {match.native ? "Native" : "Token"}
                </span>
              </div>
              <dl className="grid grid-cols-2 gap-3">
                <Field label="Chain" value={formatChain(match.chainId)} />
                <Field label="Holders" value={formatInteger(match.holders)} />
                <Field label="Market cap" value={formatUsd(match.marketCap, true)} />
                <Field label="Liquidity" value={formatUsd(match.liquidity, true)} />
              </dl>
              <Field label="Contract" value={addr || unavailable()} />
              <Button
                type="button"
                variant="outline"
                className="mt-auto min-h-10 rounded-sm"
                disabled={!addr}
                onClick={() => onSelect(match)}
              >
                Investigate this contract
              </Button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
