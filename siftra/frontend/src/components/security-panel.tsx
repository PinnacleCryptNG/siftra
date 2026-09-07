import type { Evidence } from "@/lib/types";
import { firstByMetric } from "@/lib/selectors";
import { formatPct, unavailable } from "@/lib/format";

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

  return (
    <section className="space-y-3">
      <header>
        <p className="font-mono text-[11px] tracking-[0.18em] text-muted-foreground uppercase">
          6 · Security assessment
        </p>
        <h2 className="mt-1 text-lg font-medium">Contract audit evidence</h2>
      </header>

      <p className="border border-amber-200/20 bg-amber-200/5 px-3 py-2 text-[13px] leading-6 text-foreground/90">
        LOW audit risk is not a finding that the token is safe. An audit is a
        point-in-time snapshot of available checks — never a safety guarantee.
      </p>

      {!audit && unavailableNote ? (
        <div className="border border-border px-3 py-3">
          <p className="font-mono text-[12px] text-foreground">Security audit unavailable</p>
          <p className="mt-1 text-[13px] leading-6 text-muted-foreground">{unavailableNote}</p>
        </div>
      ) : null}

      {!audit && !unavailableNote ? (
        <p className="text-[13px] text-muted-foreground">
          No security audit evidence was retrieved in this investigation.
        </p>
      ) : null}

      {audit ? (
        <dl className="grid gap-2 sm:grid-cols-2">
          <div className="border border-border px-3 py-2">
            <dt className="font-mono text-[10px] tracking-wider text-muted-foreground uppercase">
              Risk level
            </dt>
            <dd className="mt-1 font-mono text-sm">
              {typeof audit.currentValue === "string" || typeof audit.currentValue === "number"
                ? String(audit.currentValue)
                : unavailable()}
            </dd>
          </div>
          <div className="border border-border px-3 py-2">
            <dt className="font-mono text-[10px] tracking-wider text-muted-foreground uppercase">
              Verified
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
        </dl>
      ) : null}
    </section>
  );
}
