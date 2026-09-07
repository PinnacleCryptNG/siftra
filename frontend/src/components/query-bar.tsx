"use client";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { EXAMPLE_PROMPTS } from "@/lib/selectors";
import { isEvmAddress } from "@/lib/payload";

type Props = {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  disabled?: boolean;
  onExample: (prompt: string) => void;
};

export function QueryBar({ value, onChange, onSubmit, disabled, onExample }: Props) {
  const kind = isEvmAddress(value.trim())
    ? "Contract address — sent as a token investigation"
    : value.trim().length > 0
      ? "Question — sent to the live investigation agent"
      : "Enter a symbol, contract, or question";

  return (
    <div className="border-b border-border bg-card/40">
      <form
        className="mx-auto flex max-w-[1400px] flex-col gap-3 px-4 py-4 md:px-6"
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit();
        }}
      >
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
          <div className="min-w-0 flex-1">
            <label
              htmlFor="siftra-query"
              className="mb-1.5 block font-mono text-[10px] tracking-[0.16em] text-muted-foreground uppercase"
            >
              Ask a question
            </label>
            <Textarea
              id="siftra-query"
              value={value}
              disabled={disabled}
              rows={2}
              placeholder="A token, a 0x contract, or a question about what the evidence can support"
              className="min-h-[72px] resize-none rounded-sm border-border bg-background font-mono text-[13px] leading-relaxed"
              onChange={(e) => onChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                  e.preventDefault();
                  onSubmit();
                }
              }}
            />
          </div>
          <Button
            type="submit"
            disabled={disabled || value.trim() === ""}
            className="h-10 w-full shrink-0 rounded-sm px-5 font-medium tracking-wide lg:w-auto"
          >
            {disabled ? "Investigating…" : "Investigate"}
          </Button>
        </div>
        <p className="font-mono text-[11px] text-muted-foreground">{kind}</p>
        <div className="flex flex-wrap gap-1.5">
          {EXAMPLE_PROMPTS.map((prompt) => (
            <button
              key={prompt}
              type="button"
              disabled={disabled}
              onClick={() => onExample(prompt)}
              className="border border-border bg-background px-2 py-1 text-left font-mono text-[11px] text-muted-foreground hover:border-foreground/30 hover:text-foreground disabled:opacity-50"
            >
              {prompt}
            </button>
          ))}
        </div>
      </form>
    </div>
  );
}
