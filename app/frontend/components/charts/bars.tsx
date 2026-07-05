"use client";

import type { ShapContribution } from "@/lib/types";
import { featureLabel } from "@/lib/format";
import { Icon } from "@/components/Icon";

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
                  className={`absolute top-1/2 h-4 -translate-y-1/2 rounded-full ${up ? "bg-coral/85" : "bg-mint/85"}`}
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
            <span className={`readout w-14 text-right text-[11px] font-semibold ${up ? "text-coral-deep" : "text-mint-deep"}`}>
              {up ? "+" : ""}{c.shap.toFixed(2)}
            </span>
          </div>
        );
      })}
      <div className="hairline flex justify-between pt-2 text-[11px] font-medium text-bone-faint">
        <span className="flex items-center gap-1"><Icon name="arrowDownCircle" size={13} className="text-mint" /> lowers risk</span>
        <span className="flex items-center gap-1">raises risk <Icon name="arrowUpCircle" size={13} className="text-coral" /></span>
      </div>
    </div>
  );
}
