"use client";

import type { ReactNode } from "react";
import { Search } from "lucide-react";
import { AskAomiLauncher } from "@/components/ask-aomi";

export function HomeShell({ children }: { children: ReactNode }) {
  return (
    <div className="siftra-home flex min-h-dvh flex-col overflow-x-hidden">
      <header className="flex h-14 shrink-0 items-center justify-between border-b border-border/80 px-4 md:h-16 md:px-5">
        <div className="min-w-0">
          <p className="font-mono text-[13px] tracking-[0.2em] text-foreground">SIFTRA</p>
          <p className="mt-0.5 hidden font-mono text-[10px] tracking-[0.14em] text-muted-foreground uppercase sm:block">
            AI Crypto Investigation Desk
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-3">
          <AskAomiLauncher />
          <p className="hidden items-center gap-2 font-mono text-[10px] tracking-[0.12em] text-muted-foreground uppercase sm:flex">
            <span className="siftra-live-dot" aria-hidden />
            Live · Binance Evidence
          </p>
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        <aside className="hidden w-[220px] shrink-0 flex-col border-r border-border/80 bg-[oklch(0.14_0.006_80)] lg:flex">
          <nav className="px-2.5 pt-4" aria-label="Desk">
            <div className="siftra-nav-active relative flex items-center gap-2 px-3 py-2 text-[13px] text-foreground">
              <Search className="size-3.5 text-muted-foreground" strokeWidth={1.75} />
              Investigation Desk
            </div>
          </nav>
        </aside>

        <main className="min-w-0 flex-1 overflow-x-hidden px-4 pb-16 pt-10 sm:px-8 sm:pt-10 lg:px-10 lg:pt-12">
          <div className="w-full max-w-[800px]">{children}</div>
        </main>
      </div>
    </div>
  );
}
