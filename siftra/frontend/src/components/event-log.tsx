import type { InvestigationEvent } from "@/lib/types";
import { formatTime } from "@/lib/format";
import { cn } from "cn";

const ORDER = [
  "RECEIVED",
  "PARSING",
  "PLANNING",
  "RETRIEVING",
  "INVESTIGATING",
  "VERIFYING",
  "RANKING",
  "COMPLETED",
];

export function EventLog({ events }: { events: InvestigationEvent[] }) {
  if (!events.length) {
    return (
      <p className="text-[13px] text-muted-foreground">
        No investigation events were returned.
      </p>
    );
  }

  return (
    <ol className="space-y-0 border-l border-border pl-4">
      {events.map((event, i) => {
        const failed = event.status === "failed";
        return (
          <li key={`${event.timestamp}-${i}`} className="relative pb-4 last:pb-0">
            <span
              className={cn(
                "absolute top-1.5 -left-[21px] size-2 rounded-full border border-border bg-background",
                failed && "border-destructive/60 bg-destructive/40",
                event.stage === "COMPLETED" && "border-foreground/50 bg-foreground/70",
              )}
            />
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <span className="font-mono text-[10px] tracking-[0.14em] text-muted-foreground uppercase">
                {ORDER.includes(event.stage) ? event.stage : event.stage}
              </span>
              {event.tool ? (
                <span className="font-mono text-[10px] text-foreground/70">
                  {event.tool}
                </span>
              ) : null}
              {event.status ? (
                <span className="font-mono text-[10px] text-muted-foreground">
                  {event.status}
                </span>
              ) : null}
              <span className="font-mono text-[10px] text-muted-foreground/70">
                {formatTime(event.timestamp)}
              </span>
            </div>
            <p className="mt-0.5 text-[13px] leading-5 text-foreground/90">
              {event.message}
            </p>
          </li>
        );
      })}
    </ol>
  );
}
