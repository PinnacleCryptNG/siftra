import type { Evidence } from "@/lib/types";
import { firstByMetric } from "@/lib/selectors";
import { formatPct, unavailable } from "@/lib/format";

function riskTitle(level: string): string {
  const upper = level.toUpperCase();
  if (upper === "LOW") return "LOW AUDIT RISK";
  if (upper === "MEDIUM" || upper === "MID") return "MEDIUM AUDIT RISK";
  if (upper === "HIGH") return "HIGH AUDIT RISK";
  return `${upper} AUDIT RISK`;
}

export function SecurityPanel({
  evidence,
  limitations,
}: {
  evidence: Evidence[];
  limitations: string[];
}) {
  const audit = firstByMetric(evidence, "security_audit");
  const unavailableNote = limitations.find((l) =>
    /security audit is unavailable|not auditable|audit unavailable/i.test(l),
  );
  const level =
    typeof audit?.currentValue === "string" || typeof audit?.currentValue === "number"
      ? String(audit.currentValue)
      : "";

  return (
    <section className="space-y-3">
      <header>
        <p className="font-mono text-[10px] font-medium tracking-[0.18em] text-muted-foreground uppercase">
          6 · Security
        </p>
        <h2 className="mt-1 text-lg font-medium">Contract audit evidence</h2>
      </header>

      {!audit ? (
        <div className="border border-border bg-card px-5 py-5">
          <p className="font-mono text-[13px] font-semibold tracking-[0.12em] text-muted-foreground">
            AUDIT UNAVAILABLE
          </p>
          <p className="mt-3 max-w-2xl text-[13px] leading-6 text-muted-foreground">
            {unavailableNote ??
              "No security audit evidence was retrieved in this investigation."}
          </p>
        </div>
      ) : (
        <div className="border border-border bg-card px-5 py-5">
          <p className="font-mono text-[13px] font-semibold tracking-[0.12em] text-foreground">
            {riskTitle(level || "UNKNOWN")}
          </p>
          <p className="mt-1 font-mono text-[11px] font-medium tracking-[0.14em] text-amber-200/90">
            NOT A SAFETY GUARANTEE
          </p>
          <p className="mt-3 max-w-2xl text-[13px] leading-6 text-muted-foreground">
            This audit is a point-in-time snapshot of available checks. A LOW
            result does not mean the token is safe to interact with, and it does
            not explain price moves.
          </p>

          <dl className="mt-4 grid gap-2 sm:grid-cols-2">
            <div className="border border-border px-3 py-2">
              <dt className="font-mono text-[10px] tracking-wider text-muted-foreground uppercase">
                Risk level
              </dt>
              <dd className="mt-1 font-mono text-sm">{level || unavailable()}</dd>
            </div>
            <div className="border border-border px-3 py-2">
              <dt className="font-mono text-[10px] tracking-wider text-muted-foreground uppercase">
                Contract verified
              </dt>
              <dd className="mt-1 font-mono text-sm">
                {audit.supportingData && "isVerified" in audit.supportingData
                  ? String(audit.supportingData.isVerified)
                  : unavailable()}
              </dd>
            </div>
            <div className="border border-border px-3 py-2">
              <dt className="font-mono text-[10px] tracking-wider text-muted-foreground uppercase">
                Buy tax
              </dt>
              <dd className="mt-1 font-mono text-sm">
                {formatPct(audit.supportingData?.buyTax)}
              </dd>
            </div>
            <div className="border border-border px-3 py-2">
              <dt className="font-mono text-[10px] tracking-wider text-muted-foreground uppercase">
                Sell tax
              </dt>
              <dd className="mt-1 font-mono text-sm">
                {formatPct(audit.supportingData?.sellTax)}
              </dd>
            </div>
            <div className="border border-border px-3 py-2 sm:col-span-2">
              <dt className="font-mono text-[10px] tracking-wider text-muted-foreground uppercase">
                Flagged checks
              </dt>
              <dd className="mt-1 text-[13px]">
                {Array.isArray(audit.supportingData?.hitRisks) &&
                (audit.supportingData.hitRisks as unknown[]).length > 0
                  ? (audit.supportingData.hitRisks as unknown[]).map(String).join(", ")
                  : "None returned"}
              </dd>
            </div>
            {typeof audit.supportingData?.disclaimer === "string" ? (
              <div className="border border-border px-3 py-2 sm:col-span-2">
                <dt className="font-mono text-[10px] tracking-wider text-muted-foreground uppercase">
                  Audit disclaimer
                </dt>
                <dd className="mt-1 text-[12px] leading-5 text-muted-foreground">
                  {String(audit.supportingData.disclaimer)}
                </dd>
              </div>
            ) : null}
            <div className="border border-border px-3 py-2 sm:col-span-2">
              <dt className="font-mono text-[10px] tracking-wider text-muted-foreground uppercase">
                Source
              </dt>
              <dd className="mt-1 font-mono text-[12px] text-foreground/90">
                {audit.source || unavailable()}
                {audit.tool ? ` · ${audit.tool}` : ""}
              </dd>
            </div>
          </dl>
        </div>
      )}
    </section>
  );
}
