import type { ApiError } from "@/lib/types";
import { Button } from "@/components/ui/button";

export function ErrorState({ error, onRetry }: { error: ApiError; onRetry?: () => void }) {
  return (
    <section className="border border-destructive/30 bg-destructive/5 px-5 py-5">
      <p className="font-mono text-[10px] font-medium tracking-[0.18em] text-destructive uppercase">
        {error.kind.replaceAll("_", " ")}
        {error.httpStatus ? ` · HTTP ${error.httpStatus}` : ""}
      </p>
      <h2 className="mt-2 text-lg font-medium">{error.title}</h2>
      <p className="mt-2 max-w-2xl text-[13px] leading-6 text-foreground/80">{error.message}</p>
      {onRetry ? (
        <Button type="button" variant="outline" className="mt-4 rounded-sm" onClick={onRetry}>
          Try again
        </Button>
      ) : null}
    </section>
  );
}

export function CapabilityState({
  answer,
  limitations,
}: {
  answer: string;
  limitations: string[];
}) {
  const uniqueLimitations = limitations.filter(
    (line) => line.trim() && line.trim() !== answer.trim(),
  );

  return (
    <section className="border border-border bg-card px-5 py-5">
      <p className="font-mono text-[10px] font-medium tracking-[0.18em] text-muted-foreground uppercase">
        Evidence type not in scope
      </p>
      <h2 className="mt-3 text-lg font-medium tracking-tight text-foreground">
        Siftra can&apos;t verify that evidence type yet.
      </h2>
      <p className="mt-3 max-w-2xl text-[14px] leading-7 whitespace-pre-wrap text-muted-foreground">
        {answer}
      </p>
      {uniqueLimitations.length > 0 ? (
        <div className="mt-5 border-t border-border pt-4">
          <p className="font-mono text-[10px] tracking-[0.16em] text-muted-foreground uppercase">
            Current evidence scope
          </p>
          <ul className="mt-2 space-y-2">
            {uniqueLimitations.map((item) => (
              <li key={item} className="text-[13px] leading-6 text-muted-foreground">
                {item}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
