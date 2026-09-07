"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { QueryBar } from "@/components/query-bar";
import { EmptyState, PrinciplesStrip } from "@/components/empty-state";
import { WaitingState } from "@/components/waiting-state";
import { EventLog } from "@/components/event-log";
import { AmbiguityPicker } from "@/components/ambiguity-picker";
import { CapabilityState, ErrorState } from "@/components/status-panels";
import { Conclusion } from "@/components/conclusion";
import { FindingsList } from "@/components/findings-list";
import { EvidencePanel } from "@/components/evidence-panel";
import { MarketSnapshot } from "@/components/market-snapshot";
import { PriceChart } from "@/components/price-chart";
import { SecurityPanel } from "@/components/security-panel";
import { LimitationsPanel, MetadataPanel } from "@/components/limitations-panel";
import { checkBackendHealth, investigate, InvestigateRequestError } from "@/lib/api";
import { buildInvestigatePayload } from "@/lib/payload";
import { getCandles, isAmbiguous, isCapabilityLimited } from "@/lib/selectors";
import { formatTime, unavailable } from "@/lib/format";
import type { ApiError, AssetMatch, InvestigationResult } from "@/lib/types";
import { Button } from "@/components/ui/button";

type Phase = "idle" | "waiting" | "ambiguity" | "capability" | "error" | "result";

export function InvestigationDesk() {
  const [query, setQuery] = useState("");
  const [phase, setPhase] = useState<Phase>("idle");
  const [result, setResult] = useState<InvestigationResult | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [startedAt, setStartedAt] = useState(0);
  const [highlightedIds, setHighlightedIds] = useState<string[]>([]);
  const [selectedFindingId, setSelectedFindingId] = useState<string | null>(null);
  const [backendUp, setBackendUp] = useState<boolean | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    checkBackendHealth().then(setBackendUp);
  }, []);

  const run = useCallback(async (input: string, selectedContract?: string | null) => {
    const payload = buildInvestigatePayload(input, selectedContract);
    if (!payload.question && !payload.token) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setError(null);
    setResult(null);
    setHighlightedIds([]);
    setSelectedFindingId(null);
    setStartedAt(Date.now());
    setPhase("waiting");

    try {
      const next = await investigate(payload, controller.signal);
      if (controller.signal.aborted) return;
      setResult(next);
      if (isAmbiguous(next)) setPhase("ambiguity");
      else if (isCapabilityLimited(next)) setPhase("capability");
      else if (next.status === "failed") {
        setError({
          kind: "http_502",
          title: "Investigation failed",
          message:
            next.error?.details ||
            next.error?.message ||
            "The backend returned a failed investigation. No fabricated results are shown.",
        });
        setPhase("error");
      } else {
        setPhase("result");
      }
    } catch (err) {
      if (controller.signal.aborted) return;
      if (err instanceof InvestigateRequestError) {
        setError(err.error);
      } else {
        setError({
          kind: "network",
          title: "Unexpected error",
          message: "The investigation could not be displayed.",
        });
      }
      setPhase("error");
    }
  }, []);

  const onSelectMatch = (match: AssetMatch) => {
    if (!match.contractAddress) return;
    void run(query, match.contractAddress);
  };

  const candles = useMemo(() => getCandles(result), [result]);
  const inProgressLast = Boolean(
    result?.limitations?.some((l) => /latest candle is still in progress/i.test(l)),
  );
  const rejected = (result?.signals ?? []).filter((s) => s.status === "rejected");

  return (
    <div className="flex min-h-full flex-col bg-background">
      <header className="border-b border-border">
        <div className="mx-auto flex max-w-[1400px] items-start justify-between gap-4 px-4 py-3 md:px-6">
          <div>
            <p className="font-mono text-[11px] tracking-[0.28em] text-foreground">SIFTRA</p>
            <p className="mt-0.5 text-[12px] text-muted-foreground">
              What real-world asset is being investigated, what evidence matters,
              and what can we actually conclude?
            </p>
          </div>
          <div className="shrink-0 text-right">
            <p className="font-mono text-[10px] tracking-wider text-muted-foreground uppercase">
              Backend
            </p>
            <p className="font-mono text-[11px] text-foreground">
              {backendUp === null
                ? "Checking"
                : backendUp
                  ? "Reachable"
                  : "Unreachable"}
            </p>
          </div>
        </div>
      </header>

      <QueryBar
        value={query}
        onChange={setQuery}
        disabled={phase === "waiting"}
        onSubmit={() => void run(query)}
        onExample={(prompt) => {
          setQuery(prompt);
        }}
      />

      <main className="mx-auto flex w-full max-w-[1400px] flex-1 flex-col gap-8 px-4 py-6 md:px-6">
        {phase === "idle" ? <EmptyState /> : null}

        {phase === "waiting" ? <WaitingState startedAt={startedAt} /> : null}

        {phase === "error" && error ? (
          <ErrorState error={error} onRetry={() => void run(query)} />
        ) : null}

        {phase === "capability" && result ? (
          <CapabilityState
            answer={result.answer || "This request needs evidence Siftra cannot provide."}
            limitations={result.limitations ?? []}
          />
        ) : null}

        {phase === "ambiguity" && result ? (
          <AmbiguityPicker
            subject={result.subject}
            matches={result.matches ?? []}
            onSelect={onSelectMatch}
          />
        ) : null}

        {phase === "result" && result ? (
          <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
            <div className="flex min-w-0 flex-col gap-10">
              <section className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-mono text-[11px] tracking-[0.18em] text-muted-foreground uppercase">
                    Observable investigation
                  </p>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="rounded-md"
                    onClick={() => {
                      setPhase("idle");
                      setResult(null);
                    }}
                  >
                    New investigation
                  </Button>
                </div>
                <EventLog events={result.events ?? []} />
              </section>

              <Conclusion
                answer={result.answer}
                status={result.status}
                subject={result.subject}
              />

              <FindingsList
                findings={result.rankedFindings ?? []}
                rejected={rejected}
                selectedId={selectedFindingId}
                onSelect={(id, ids) => {
                  setSelectedFindingId(id);
                  setHighlightedIds(ids);
                  document
                    .getElementById(`evidence-${ids[0] ?? ""}`)
                    ?.scrollIntoView({ behavior: "smooth", block: "nearest" });
                }}
              />

              <div className="lg:hidden">
                <EvidencePanel
                  evidence={result.evidence ?? []}
                  highlightedIds={highlightedIds}
                />
              </div>

              <MarketSnapshot evidence={result.evidence ?? []} />
              <PriceChart candles={candles} inProgressLast={inProgressLast} />
              <SecurityPanel
                evidence={result.evidence ?? []}
                limitations={result.limitations ?? []}
              />
              <LimitationsPanel limitations={result.limitations ?? []} />
              <MetadataPanel
                items={[
                  {
                    label: "Investigation ID",
                    value: result.investigationId || unavailable(),
                  },
                  { label: "Subject", value: result.subject || unavailable() },
                  { label: "Intent", value: result.intentClass || unavailable() },
                  { label: "Provider", value: result.provider || unavailable() },
                  {
                    label: "Execution mode",
                    value: result.executionMode || unavailable(),
                  },
                  {
                    label: "Iterations",
                    value:
                      typeof result.iterations === "number"
                        ? String(result.iterations)
                        : unavailable(),
                  },
                  {
                    label: "Investigated at",
                    value: formatTime(result.investigatedAt),
                  },
                  { label: "Question", value: result.question || unavailable() },
                ]}
              />
            </div>

            <aside className="hidden lg:block">
              <div className="sticky top-4 space-y-6 border border-border bg-card/30 p-4">
                <EvidencePanel
                  evidence={result.evidence ?? []}
                  highlightedIds={highlightedIds}
                />
              </div>
            </aside>
          </div>
        ) : null}
      </main>

      <PrinciplesStrip />
    </div>
  );
}
