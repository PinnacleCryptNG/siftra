import type { InvestigationEvent } from "@/lib/types";
import { formatTime } from "@/lib/format";
import { cn } from "cn";

function headline(event: InvestigationEvent): string {
  const tool = event.tool ?? "";
  const stage = event.stage;

  if (stage === "RECEIVED") return "Request understood";
  if (stage === "PARSING") {
    if (/no investigable/i.test(event.message)) return "Asset not identified";
    if (/identified subject|parsed subject/i.test(event.message)) return "Asset identified";
    return "Request understood";
  }
  if (stage === "PLANNING") return "Investigation planned";
  if (stage === "RETRIEVING") {
    if (/search_token|query-token-info:search/i.test(tool)) {
      return event.status === "started" ? "Searching tokens" : "Token search completed";
    }
    if (/get_market_data|query-token-info:dynamic/i.test(tool)) {
      return "Market evidence retrieved";
    }
    if (/get_price_history|kline/i.test(tool)) {
      return "Recent price structure examined";
    }
    if (/audit_token|query-token-audit/i.test(tool)) {
      return "Security evidence retrieved";
    }
    if (/get_token_metadata|query-token-info:meta/i.test(tool)) {
      return "Metadata retrieved";
    }
    if (event.status === "started") return "Retrieving evidence";
    if (event.status === "failed") return "Evidence retrieval failed";
    return "Evidence retrieved";
  }
  if (stage === "INVESTIGATING") return "Evidence examined";
  if (stage === "VERIFYING") return "Signals verified";
  if (stage === "RANKING") return "Findings ranked";
  if (stage === "COMPLETED") return "Investigation complete";
  return stage.replaceAll("_", " ");
}

function visibleEvents(events: InvestigationEvent[]): InvestigationEvent[] {
  return events.filter((event) => {
    if (event.status !== "started") return true;
    return !events.some(
      (other) =>
        other !== event &&
        other.stage === event.stage &&
        other.tool === event.tool &&
        other.status === "completed",
    );
  });
}

export function EventLog({ events }: { events: InvestigationEvent[] }) {
  const shown = visibleEvents(events);

  if (shown.length === 0) {
    return (
      <p className="text-[13px] text-muted-foreground">
        No investigation events were returned for this run.
      </p>
    );
  }

  return (
    <details className="border border-border bg-card">
      <summary className="cursor-pointer list-none px-4 py-3 font-mono text-[10px] font-medium tracking-[0.18em] text-muted-foreground uppercase marker:content-none [&::-webkit-details-marker]:hidden">
        Investigation trace · {shown.length} events
      </summary>
      <ol className="border-t border-border">
        {shown.map((event, i) => {
          const failed = event.status === "failed";
          return (
            <li
              key={`${event.timestamp}-${event.stage}-${i}`}
              className="flex gap-3 border-b border-border px-4 py-2.5 last:border-b-0"
            >
              <span
                className={cn(
                  "mt-1.5 size-1.5 shrink-0",
                  failed
                    ? "bg-rose-300/80"
                    : event.status === "completed" || event.stage === "COMPLETED"
                      ? "bg-teal-300/80"
                      : "bg-muted-foreground/50",
                )}
              />
              <div className="min-w-0 flex-1">
                <p className="text-[13px] text-foreground">{headline(event)}</p>
                <p className="mt-0.5 text-[12px] leading-5 text-muted-foreground">
                  {event.message}
                </p>
              </div>
              <span className="shrink-0 font-mono text-[10px] tabular-nums text-muted-foreground">
                {formatTime(event.timestamp)}
              </span>
            </li>
          );
        })}
      </ol>
    </details>
  );
}
