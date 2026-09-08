"use client";

import { ArrowRight, Search } from "lucide-react";

type Props = {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  disabled?: boolean;
};

const PLACEHOLDER = "Ask about an asset, token, contract, or market question...";

export function HomeQuery({ value, onChange, onSubmit, disabled }: Props) {
  return (
    <form
      className="w-full"
      onSubmit={(e) => {
        e.preventDefault();
        if (value.trim() !== "") onSubmit();
      }}
    >
      <label htmlFor="siftra-query" className="sr-only">
        {PLACEHOLDER}
      </label>
      <div className="siftra-command flex h-[60px] items-center gap-2.5 px-3 sm:h-[68px] sm:gap-3 sm:px-4">
        <Search
          className="size-[18px] shrink-0 text-muted-foreground"
          strokeWidth={1.6}
          aria-hidden
        />
        <div className="relative min-w-0 flex-1 self-stretch">
          {value === "" ? (
            <span
              className="pointer-events-none absolute inset-0 flex items-center text-[13px] leading-[1.25] text-muted-foreground/75 sm:text-[16px] sm:leading-normal"
              aria-hidden
            >
              <span className="block w-full line-clamp-2 sm:truncate sm:line-clamp-1">
                {PLACEHOLDER}
              </span>
            </span>
          ) : null}
          <input
            id="siftra-query"
            value={value}
            disabled={disabled}
            autoComplete="off"
            spellCheck={false}
            placeholder=""
            className="h-full w-full bg-transparent text-[15px] leading-normal text-foreground outline-none disabled:opacity-50 sm:text-[16px]"
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                if (value.trim() !== "") onSubmit();
              }
            }}
          />
        </div>
        <button
          type="submit"
          disabled={disabled || value.trim() === ""}
          aria-label="Investigate"
          className="siftra-command-go flex size-9 shrink-0 items-center justify-center disabled:opacity-35"
        >
          <ArrowRight className="size-4" strokeWidth={1.75} />
        </button>
      </div>
    </form>
  );
}
