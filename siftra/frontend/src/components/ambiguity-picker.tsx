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
      <dd className="truncate font-mono text-[12px] text-foreground">{value}</dd>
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
  const label = subject ? `Which ${subject} are you investigating?` : "Which asset are you investigating?";

  return (
    <div className="space-y-4">
      <div>
        <p className="font-mono text-[11px] tracking-[0.18em] text-muted-foreground uppercase">
          Asset resolution required
        </p>
        <h2 className="mt-1 text-xl font-medium tracking-tight">{label}</h2>
        <p className="mt-2 max-w-2xl text-[13px] leading-6 text-muted-foreground">
          Multiple tokens matched this query. Siftra will not pick the first
          search result. Select the contract you mean. Labels such as official
          or canonical are not used unless the backend provides them.
        </p>
      </div>
      <ul className="grid gap-3 md:grid-cols-2">
        {matches.map((match, i) => {
          const addr = match.contractAddress ?? "";
          return (
            <li
              key={`${addr}-${i}`}
              className="flex flex-col gap-3 border border-border bg-card/50 p-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-mono text-sm text-foreground">
                    {match.symbol || unavailable()}
                  </p>
                  <p className="text-[13px] text-muted-foreground">
                    {match.name || unavailable()}
                  </p>
                </div>
                <span className="font-mono text-[10px] tracking-wider text-muted-foreground uppercase">
                  {match.native ? "Native" : "Token"}
                </span>
              </div>
              <dl className="grid grid-cols-2 gap-2">
                <Field label="Chain" value={formatChain(match.chainId)} />
                <Field label="Holders" value={formatInteger(match.holders)} />
                <Field label="Market cap" value={formatUsd(match.marketCap, true)} />
                <Field label="Liquidity" value={formatUsd(match.liquidity, true)} />
              </dl>
              <p className="break-all font-mono text-[11px] text-muted-foreground">
                {addr || unavailable()}
              </p>
              <Button
                type="button"
                variant="outline"
                className="mt-auto rounded-md"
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
