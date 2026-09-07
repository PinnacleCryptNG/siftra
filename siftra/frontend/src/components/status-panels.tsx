import type { ApiError } from "@/lib/types";
import { Button } from "@/components/ui/button";

export function ErrorState({ error, onRetry }: { error: ApiError; onRetry?: () => void }) {
  return (
    <div className="border border-destructive/30 bg-destructive/5 px-4 py-5">
      <p className="font-mono text-[11px] tracking-[0.18em] text-destructive uppercase">
        {error.kind.replaceAll("_", " ")}
        {error.httpStatus ? ` · HTTP ${error.httpStatus}` : ""}
      </p>
      <h2 className="mt-1 text-lg font-medium">{error.title}</h2>
      <p className="mt-2 max-w-2xl text-[13px] leading-6 text-foreground/80">{error.message}</p>
      {onRetry ? (
        <Button type="button" variant="outline" className="mt-4 rounded-md" onClick={onRetry}>
          Try again
        </Button>
      ) : null}
    </div>
  );
}

export function CapabilityState({ answer, limitations }: { answer: string; limitations: string[] }) {
  return (
    <div className="border border-border bg-card/40 px-4 py-5">
      <p className="font-mono text-[11px] tracking-[0.18em] text-muted-foreground uppercase">
        Capability boundary
      </p>
      <h2 className="mt-1 text-xl font-medium tracking-tight">
        Siftra can&apos;t investigate this evidence type yet.
      </h2>
      <p className="mt-3 max-w-2xl text-[14px] leading-7 whitespace-pre-wrap text-foreground/90">
        {answer}
      </p>
      {limitations.length > 0 ? (
        <ul className="mt-4 space-y-2">
          {limitations.map((item) => (
            <li
              key={item}
              className="border-l-2 border-border pl-3 text-[13px] leading-6 text-muted-foreground"
            >
              {item}
            </li>
          ))}
        </ul>
      ) : null}
      <p className="mt-4 font-mono text-[11px] text-muted-foreground">
        No market dashboard is shown. No findings were invented. This request was not retried.
      </p>
    </div>
  );
}
