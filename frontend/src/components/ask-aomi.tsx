"use client";

import dynamic from "next/dynamic";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { ArrowRight, X } from "lucide-react";
import { buildAomiPrompts, type AomiPrompt } from "@/lib/aomi";
import { deliverAomiPrompt } from "@/lib/aomi-composer";

const AomiWidgetPane = dynamic(() => import("@/components/aomi-widget-pane"), {
  ssr: false,
  loading: () => (
    <p className="px-4 py-6 font-mono text-[11px] tracking-[0.12em] text-muted-foreground uppercase">
      Opening Aomi
    </p>
  ),
});

type QueuedPrompt = {
  id: string;
  text: string;
  nonce: number;
};

type AskAomiContextValue = {
  prompts: AomiPrompt[];
  sendingId: string | null;
  openAsk: () => void;
  ask: (prompt: AomiPrompt) => void;
};

const AskAomiContext = createContext<AskAomiContextValue | null>(null);

function useAskAomi() {
  const value = useContext(AskAomiContext);
  if (!value) {
    throw new Error("Ask Aomi is only available inside AskAomiProvider");
  }
  return value;
}

export function AskAomiProvider({
  address,
  children,
}: {
  address: string | null;
  children: ReactNode;
}) {
  const titleId = useId();
  const prompts = useMemo(() => buildAomiPrompts(address), [address]);
  const [open, setOpen] = useState(false);
  const [queued, setQueued] = useState<QueuedPrompt | null>(null);
  const [sendingId, setSendingId] = useState<string | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);
  const [deliveredNonce, setDeliveredNonce] = useState(0);
  const [promptsOpen, setPromptsOpen] = useState(true);
  const [paneNode, setPaneNode] = useState<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  useEffect(() => {
    if (!open || !queued || !paneNode || queued.nonce === deliveredNonce) return;
    const prompt = queued;
    let cancelled = false;
    void deliverAomiPrompt(paneNode, prompt.text, () => cancelled).then((ok) => {
      if (cancelled) return;
      if (ok) {
        setDeliveredNonce(prompt.nonce);
        setSendingId((current) => (current === prompt.id ? null : current));
        setQueued((current) => (current?.nonce === prompt.nonce ? null : current));
        return;
      }
      setSendingId((current) => (current === prompt.id ? null : current));
      setSendError("Aomi didn't accept that prompt. Try it again.");
    });
    return () => {
      cancelled = true;
    };
  }, [deliveredNonce, open, paneNode, queued]);

  const openAsk = useCallback(() => {
    setSendError(null);
    setOpen(true);
  }, []);

  const ask = useCallback((prompt: AomiPrompt) => {
    setSendError(null);
    setSendingId(prompt.id);
    setQueued({ id: prompt.id, text: prompt.text, nonce: Date.now() });
    setPromptsOpen(false);
    setOpen(true);
  }, []);

  const close = useCallback(() => {
    setOpen(false);
    setSendingId(null);
  }, []);

  const value = useMemo(
    () => ({ prompts, sendingId, openAsk, ask }),
    [ask, openAsk, prompts, sendingId],
  );

  return (
    <AskAomiContext.Provider value={value}>
      {children}
      {open
        ? createPortal(
            <div className="fixed inset-0 z-50 flex justify-end">
              <button
                type="button"
                className="absolute inset-0 bg-black/55"
                aria-label="Close Ask Aomi"
                onClick={close}
              />
              <section
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
                data-testid="ask-aomi-drawer"
                className="relative flex h-dvh w-full max-w-full flex-col overflow-hidden border-border bg-[oklch(0.16_0.006_80)] sm:w-[min(880px,100vw)] sm:border-l"
              >
                <header className="flex shrink-0 items-center justify-between gap-3 border-b border-border/80 px-4 py-3">
                  <div className="min-w-0">
                    <p
                      id={titleId}
                      className="font-mono text-[12px] tracking-[0.18em] text-foreground uppercase"
                    >
                      Ask Aomi
                    </p>
                    <p className="mt-0.5 truncate font-mono text-[10px] tracking-[0.12em] text-muted-foreground uppercase">
                      Base · Ethereum · Guest
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      aria-expanded={promptsOpen}
                      onClick={() => setPromptsOpen((current) => !current)}
                      className="border border-border/80 px-2 py-1 font-mono text-[10px] tracking-[0.12em] text-muted-foreground uppercase transition-colors hover:text-foreground"
                    >
                      Prompts
                    </button>
                    <button
                      type="button"
                      onClick={close}
                      aria-label="Close"
                      className="flex size-8 shrink-0 items-center justify-center text-muted-foreground transition-colors hover:text-foreground"
                    >
                      <X className="size-4" strokeWidth={1.75} />
                    </button>
                  </div>
                </header>

                {promptsOpen ? (
                  <div className="max-h-[34vh] shrink-0 overflow-y-auto border-b border-border/80">
                    <AomiPromptList />
                  </div>
                ) : null}
                {sendError ? (
                  <p role="alert" className="shrink-0 px-4 py-2 text-[13px] text-destructive">
                    {sendError}
                  </p>
                ) : null}
                <div
                  ref={setPaneNode}
                  className="siftra-aomi relative min-h-0 flex-1 overflow-hidden"
                >
                  <div className="absolute inset-0">
                    <AomiWidgetPane />
                  </div>
                </div>
              </section>
            </div>,
            document.body,
          )
        : null}
    </AskAomiContext.Provider>
  );
}

export function AskAomiLauncher() {
  const { openAsk } = useAskAomi();
  return (
    <button
      type="button"
      data-testid="ask-aomi-open"
      onClick={openAsk}
      className="shrink-0 border border-border/80 px-2.5 py-1.5 font-mono text-[10px] tracking-[0.14em] text-foreground uppercase transition-colors hover:bg-muted"
    >
      Ask Aomi
    </button>
  );
}

export function AskAomiPanel({
  heading = "Check the chain before you sign.",
  lede = "Ask Aomi to read balances, inspect a contract, or simulate a swap on Base. Chat starts in guest mode. A wallet is connected in Aomi's sidebar only when a transaction needs a signature.",
}: {
  heading?: string;
  lede?: string;
}) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="border-t border-border/70 pt-8">
      <div className="flex items-baseline justify-between gap-3">
        <p className="font-mono text-[10px] tracking-[0.2em] text-muted-foreground uppercase">
          Ask Aomi
        </p>
        <p className="shrink-0 font-mono text-[10px] tracking-[0.12em] text-muted-foreground uppercase">
          Base · Guest
        </p>
      </div>
      <h2
        id={headingId}
        className="mt-3 text-[18px] leading-6 font-medium tracking-[-0.02em] text-foreground"
      >
        {heading}
      </h2>
      <p className="mt-2 max-w-[540px] text-[14px] leading-6 text-muted-foreground">
        {lede}
      </p>
      <div className="mt-4 border-y border-border/70">
        <AomiPromptList />
      </div>
    </section>
  );
}

function AomiPromptList() {
  const { prompts, ask, sendingId } = useAskAomi();
  return (
    <ul>
      {prompts.map((prompt) => {
        const sending = sendingId === prompt.id;
        return (
          <li key={prompt.id} className="border-b border-border/60 last:border-b-0">
            <button
              type="button"
              data-testid="aomi-starter"
              data-prompt-id={prompt.id}
              disabled={sendingId !== null}
              aria-busy={sending}
              onClick={() => ask(prompt)}
              className="group flex w-full min-w-0 items-center gap-3 px-1 py-3 text-left transition-colors hover:bg-[oklch(0.2_0.007_80)] disabled:opacity-60"
            >
              <span className="min-w-0 flex-1">
                <span className="block text-[14px] leading-5 text-foreground">
                  {prompt.title}
                </span>
                <span className="mt-0.5 block text-[12px] leading-5 text-muted-foreground">
                  {sending ? "Sending to Aomi…" : prompt.detail}
                </span>
              </span>
              <ArrowRight
                className="size-3.5 shrink-0 text-muted-foreground transition-transform duration-150 group-hover:translate-x-0.5"
                strokeWidth={1.75}
                aria-hidden
              />
            </button>
          </li>
        );
      })}
    </ul>
  );
}
