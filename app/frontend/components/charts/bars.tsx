"use client";

import type { ShapContribution } from "@/lib/types";
import { featureLabel } from "@/lib/format";

/** Horizontal diverging SHAP bars: red pushes risk UP, teal pushes it DOWN. */
export function ShapWaterfall({ contributions }: { contributions: ShapContribution[] }) {
  const max = Math.max(...contributions.map((c) => Math.abs(c.shap)), 1e-6);
  return (
    <div className="space-y-2">
      {contributions.map((c, i) => {
        const up = c.shap > 0;
        const w = (Math.abs(c.shap) / max) * 50; // % of half-width
        return (
          <div
            key={c.feature}
            className="group grid grid-cols-[1fr_auto] items-center gap-3"
            style={{ animation: `rise 0.5s ${0.04 * i + 0.05}s both` }}
          >
            <div className="flex items-center">
              <div className="relative h-6 w-full">
                <div className="absolute left-1/2 top-0 h-full w-px bg-ink-400/70" />
                <div
                  className={`absolute top-1/2 h-3.5 -translate-y-1/2 rounded-sm ${up ? "bg-deceit/80" : "bg-veritas/80"}`}
                  style={up ? { left: "50%", width: `${w}%` } : { right: "50%", width: `${w}%` }}
                />
                <span
                  className={`absolute top-1/2 -translate-y-1/2 text-[11px] text-bone-dim ${up ? "left-[calc(50%+8px)]" : "right-[calc(50%+8px)] text-right"}`}
                  style={{ maxWidth: "46%" }}
                >
                  {featureLabel(c.feature)}
                </span>
              </div>
            </div>
            <span className={`readout w-14 text-right text-[11px] ${up ? "text-deceit" : "text-veritas"}`}>
              {up ? "+" : ""}{c.shap.toFixed(2)}
            </span>
          </div>
        );
      })}
      <div className="hairline flex justify-between pt-2 font-mono text-[9.5px] uppercase tracking-[0.14em] text-bone-faint">
        <span>← lowers risk</span>
        <span>raises risk →</span>
      </div>
    </div>
  );
}

/** Internal vs external value as paired bars with a drop annotation. */
export function MetricDropBars({
  internal, external, max = 1, format = (x: number) => x.toFixed(3), invertGood = false,
}: { internal: number; external: number; max?: number; format?: (x: number) => string; invertGood?: boolean }) {
  const bars = [
    { label: "MIMIC", v: internal, color: "#48d6b6" },
    { label: "eICU", v: external, color: "#f0623a" },
  ];
  return (
    <div className="flex h-full items-end gap-4">
      {bars.map((b) => (
        <div key={b.label} className="flex flex-1 flex-col items-center gap-2">
          <span className="readout text-sm" style={{ color: b.color }}>{format(b.v)}</span>
          <div className="flex h-28 w-full items-end overflow-hidden rounded-t bg-ink-700/50">
            <div
              className="w-full rounded-t"
              style={{ height: `${Math.max(2, (b.v / max) * 100)}%`, background: `linear-gradient(180deg, ${b.color}, ${b.color}55)`, animation: "rise 0.8s both" }}
            />
          </div>
          <span className="label">{b.label}</span>
        </div>
      ))}
    </div>
  );
}
