"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { QueryBar } from "@/components/query-bar";
import { EmptyState, HomeMeta, HomePrinciples, PrinciplesStrip } from "@/components/empty-state";
import { HomeShell } from "@/components/home-shell";
import { HomeQuery } from "@/components/home-query";
import { WaitingState } from "@/components/waiting-state";
import { EventLog } from "@/components/event-log";
import { AmbiguityPicker } from "@/components/ambiguity-picker";
import { CapabilityState, ErrorState } from "@/components/status-panels";
import { Conclusion } from "@/components/conclusion";
import { IdentityPanel } from "@/components/identity-panel";
import { WhatMatters, pickDominantFinding } from "@/components/what-matters";
import { FindingsList } from "@/components/findings-list";
import { EvidencePanel } from "@/components/evidence-panel";
import { MarketSnapshot } from "@/components/market-snapshot";
import { PriceChart } from "@/components/price-chart";
import { SecurityPanel } from "@/components/security-panel";
import { LimitationsPanel, MetadataPanel } from "@/components/limitations-panel";
import { checkBackendHealth, investigate, InvestigateRequestError } from "@/lib/api";
import { buildInvestigatePayload, extractEvmAddress } from "@/lib/payload";
import { getCandles, getResolvedIdentity, isAmbiguous, isCapabilityLimited } from "@/lib/selectors";
import { formatTime, unavailable } from "@/lib/format";
import type { ApiError, AssetMatch, InvestigationResult } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { AskAomiPanel, AskAomiProvider, AskAomiLauncher } from "@/components/ask-aomi";

type Phase = "idle" | "waiting" | "ambiguity" | "capability" | "error" | "result";

export function InvestigationDesk() {
  const [query, setQuery] = useState("");
  const [phase, setPhase] = useState<Phase>("idle");
  const [result, setResult] = useState<InvestigationResult | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [startedAt, setStartedAt] = useState(0);
  const [selectedFindingId, setSelectedFindingId] = useState<string | null>(null);
  const [backendUp, setBackendUp] = useState<boolean | null>(null);
  const [submittedContract, setSubmittedContract] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    checkBackendHealth().then(setBackendUp);
  }, []);

  const selectFinding = useCallback((id: string, _evidenceIds: string[]) => {
    setSelectedFindingId(id);
    document
      .getElementById("evidence-panel")
      ?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, []);

  const run = useCallback(async (input: string, selectedContract?: string | null) => {
    const payload = buildInvestigatePayload(input, selectedContract);
    if (!payload.question && !payload.token) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setError(null);
    setResult(null);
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
        const findings = next.rankedFindings ?? [];
        const dominant = pickDominantFinding(findings) ?? findings[0] ?? null;
        setSelectedFindingId(dominant?.id ?? null);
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
    setSubmittedContract(match.contractAddress);
    void run(query, match.contractAddress);
  };

  const submitQuery = () => {
    setSubmittedContract(extractEvmAddress(query));
    void run(query);
  };

  const candles = useMemo(() => getCandles(result), [result]);
  const resolvedIdentity = useMemo(() => getResolvedIdentity(result), [result]);
  const inProgressLast = Boolean(
    result?.limitations?.some((l) => /latest candle is still in progress/i.test(l)),
  );
  const rejected = (result?.signals ?? []).filter((s) => s.status === "rejected");

  const desk =
    phase === "idle" ? (
      <HomeShell>
        <EmptyState />
        <div className="mt-8 sm:mt-8">
          <HomeQuery
            value={query}
            onChange={setQuery}
            disabled={false}
            onSubmit={submitQuery}
          />
        </div>
        <HomeMeta />
        <div className="mt-10">
          <AskAomiPanel />
        </div>
        <HomePrinciples />
      </HomeShell>
    ) : (
    <div className="flex min-h-full flex-col overflow-x-hidden bg-background">
      <header className="border-b border-border">
        <div className="mx-auto flex max-w-[1400px] items-start justify-between gap-4 px-4 py-3 md:px-6">
          <div className="min-w-0">
            <p className="font-mono text-[11px] tracking-[0.28em] text-foreground">SIFTRA</p>
            <p className="mt-0.5 max-w-xl text-[12px] leading-5 text-muted-foreground">
              Ask a question. Retrieve evidence. Verify what matters. Conclude only what the evidence supports.
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-3">
            <AskAomiLauncher />
            <div className="hidden text-right sm:block">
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
        </div>
      </header>

      <QueryBar
        value={query}
        onChange={setQuery}
        disabled={phase === "waiting"}
        onSubmit={submitQuery}
      />

      <main className="mx-auto flex w-full min-w-0 max-w-[1100px] flex-1 flex-col gap-8 px-4 py-6 md:px-6">
        {phase === "waiting" ? (
          <WaitingState
            startedAt={startedAt}
            query={query}
            contractAddress={submittedContract}
          />
        ) : null}

        {phase === "error" && error ? (
          <ErrorState error={error} onRetry={submitQuery} />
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
          <div className="flex min-w-0 flex-col gap-8">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-mono text-[10px] tracking-[0.18em] text-muted-foreground uppercase">
                Investigation result
              </p>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="rounded-sm"
                onClick={() => {
                  setPhase("idle");
                  setResult(null);
                  setSelectedFindingId(null);
                  setSubmittedContract(null);
                }}
              >
                New investigation
              </Button>
            </div>

            <AskAomiPanel
              heading="Act on this investigation"
              lede="Siftra reported what the evidence supports. Aomi can read the address on Base, simulate a swap, or check approval risk before anything is signed."
            />

            <Conclusion
              answer={result.answer}
              status={result.status}
              subject={result.subject}
            />

            {resolvedIdentity ? <IdentityPanel identity={resolvedIdentity} /> : null}

            <WhatMatters
              findings={result.rankedFindings ?? []}
              signals={result.signals ?? []}
              selectedId={selectedFindingId}
              onSelect={selectFinding}
            />

            <FindingsList
              findings={result.rankedFindings ?? []}
              rejected={rejected}
              signals={result.signals ?? []}
              selectedId={selectedFindingId}
              onSelect={selectFinding}
            />

            <EvidencePanel
              evidence={result.evidence ?? []}
              findings={result.rankedFindings ?? []}
              selectedFindingId={selectedFindingId}
            />

            <MarketSnapshot evidence={result.evidence ?? []} />
            <PriceChart candles={candles} inProgressLast={inProgressLast} />
            <SecurityPanel
              evidence={result.evidence ?? []}
              limitations={result.limitations ?? []}
            />
            <LimitationsPanel limitations={result.limitations ?? []} />

            <EventLog events={result.events ?? []} />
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
        ) : null}
      </main>

      <PrinciplesStrip />
    </div>
    );

  return (
    <AskAomiProvider address={submittedContract}>{desk}</AskAomiProvider>
  );
}
