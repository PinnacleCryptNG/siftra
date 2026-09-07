"use client";

import type { Candle } from "@/lib/types";
import { formatUsd } from "@/lib/format";

export function PriceChart({
  candles,
  inProgressLast,
}: {
  candles: Candle[];
  inProgressLast: boolean;
}) {
  if (candles.length === 0) {
    return (
      <section className="space-y-2">
        <p className="font-mono text-[11px] tracking-[0.18em] text-muted-foreground uppercase">
          Price history
        </p>
        <p className="text-[13px] text-muted-foreground">
          No historical candles were returned. No chart is drawn.
        </p>
      </section>
    );
  }

  const usable = candles.filter(
    (c) =>
      Number.isFinite(c.high) &&
      Number.isFinite(c.low) &&
      Number.isFinite(c.open) &&
      Number.isFinite(c.close),
  );
  if (usable.length === 0) {
    return (
      <p className="text-[13px] text-muted-foreground">
        Candle rows were present but lacked numeric OHLC values.
      </p>
    );
  }

  const highs = usable.map((c) => Number(c.high));
  const lows = usable.map((c) => Number(c.low));
  const min = Math.min(...lows);
  const max = Math.max(...highs);
  const span = max - min || 1;
  const width = 640;
  const height = 180;
  const pad = 12;
  const innerH = height - pad * 2;
  const slot = (width - pad * 2) / usable.length;
  const y = (v: number) => pad + ((max - v) / span) * innerH;

  return (
    <section className="space-y-3">
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <p className="font-mono text-[11px] tracking-[0.18em] text-muted-foreground uppercase">
            Recent price window
          </p>
          <h2 className="mt-1 text-lg font-medium">Retrieved candles only</h2>
        </div>
        {inProgressLast ? (
          <p className="font-mono text-[11px] text-amber-200/80">
            Latest candle is still forming — volume and close are partial
          </p>
        ) : null}
      </header>
      <div className="overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-[180px] w-full min-w-[480px] text-foreground"
          role="img"
          aria-label="Recent price candles from retrieved evidence"
        >
          <line
            x1={pad}
            x2={width - pad}
            y1={y(min)}
            y2={y(min)}
            className="stroke-border"
            strokeWidth="1"
          />
          {usable.map((c, i) => {
            const x = pad + i * slot + slot / 2;
            const isLast = i === usable.length - 1;
            const forming = inProgressLast && isLast;
            const up = Number(c.close) >= Number(c.open);
            const color = forming ? "currentColor" : up ? "#7dd3c0" : "#c4b5a0";
            const opacity = forming ? 0.45 : 0.9;
            const bodyTop = y(Math.max(Number(c.open), Number(c.close)));
            const bodyBot = y(Math.min(Number(c.open), Number(c.close)));
            const bodyH = Math.max(1, bodyBot - bodyTop);
            const w = Math.max(2, slot * 0.45);
            return (
              <g key={i} opacity={opacity}>
                <line
                  x1={x}
                  x2={x}
                  y1={y(Number(c.high))}
                  y2={y(Number(c.low))}
                  stroke={color}
                  strokeWidth="1"
                />
                <rect
                  x={x - w / 2}
                  y={bodyTop}
                  width={w}
                  height={bodyH}
                  fill={forming ? "none" : color}
                  stroke={color}
                  strokeWidth={forming ? 1 : 0}
                  strokeDasharray={forming ? "2 2" : undefined}
                />
              </g>
            );
          })}
        </svg>
      </div>
      <p className="font-mono text-[11px] text-muted-foreground">
        Window {formatUsd(min)} – {formatUsd(max)} · {usable.length} candles
        {inProgressLast ? " · last body outlined = in progress" : ""}
      </p>
    </section>
  );
}
