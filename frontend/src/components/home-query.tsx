"use client";

import { ArrowRight, Search } from "lucide-react";

type Props = {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  disabled?: boolean;
};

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
        Ask about an asset, token, contract, or market question
      </label>
      <div className="siftra-command flex h-[60px] items-center gap-3 px-3.5 sm:h-[68px] sm:px-4">
        <Search
          className="size-[18px] shrink-0 text-muted-foreground"
          strokeWidth={1.6}
          aria-hidden
        />
        <input
          id="siftra-query"
          value={value}
          disabled={disabled}
          autoComplete="off"
          spellCheck={false}
          placeholder="Ask about an asset, token, contract, or market question..."
          className="min-w-0 flex-1 bg-transparent text-[15px] leading-normal text-foreground outline-none placeholder:text-muted-foreground/75 disabled:opacity-50 sm:text-[16px]"
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              if (value.trim() !== "") onSubmit();
            }
          }}
        />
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
