"use client";

import type { ReactNode } from "react";
import { Search } from "lucide-react";

export function HomeShell({ children }: { children: ReactNode }) {
  return (
    <div className="siftra-home flex min-h-dvh flex-col overflow-x-hidden">
      <header className="flex h-[70px] shrink-0 items-center justify-between border-b border-border/80 px-4 md:px-5">
        <div className="flex min-w-0 items-center gap-3">
          <p className="font-mono text-[13px] font-medium tracking-[0.22em] text-foreground">
            SIFTRA
          </p>
          <span
            aria-hidden
            className="hidden h-4 w-px bg-border sm:block"
          />
          <p className="hidden truncate font-mono text-[11px] tracking-[0.04em] text-muted-foreground sm:block">
            AI Crypto Investigation Desk
          </p>
        </div>
        <p className="flex shrink-0 items-center gap-2 font-mono text-[10px] tracking-[0.08em] text-muted-foreground uppercase sm:text-[11px] sm:normal-case sm:tracking-[0.02em]">
          <span className="siftra-live-dot" aria-hidden />
          <span className="sm:hidden">Live</span>
          <span className="hidden sm:inline">Live · Binance Evidence</span>
        </p>
      </header>

      <div className="flex min-h-0 flex-1">
        <aside className="hidden w-[232px] shrink-0 flex-col border-r border-border/80 bg-[oklch(0.145_0.008_80)] lg:flex">
          <nav className="px-3 pt-5" aria-label="Desk">
            <div className="siftra-nav-active relative flex items-center gap-2.5 px-3 py-2 text-[13px] text-foreground">
              <Search className="size-3.5 text-muted-foreground" strokeWidth={1.75} />
              Investigation Desk
            </div>
          </nav>
        </aside>

        <main className="min-w-0 flex-1 overflow-x-hidden px-4 pb-20 pt-8 sm:px-8 sm:pt-12 lg:px-12 lg:pt-[72px]">
          <div className="mx-auto w-full max-w-[1120px]">{children}</div>
        </main>
      </div>
    </div>
  );
}
