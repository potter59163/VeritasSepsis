"use client";

import type { ShapContribution } from "@/lib/types";
import { featureLabel } from "@/lib/format";
import { Icon } from "@/components/Icon";

/**
 * Horizontal diverging SHAP bars: red pushes risk UP, teal pushes it DOWN.
 * Names live in their own column so the list stays scannable — putting them
 * beside the bar made them sit on top of the fill and flip sides row to row.
 */
const ROW = "grid grid-cols-[7.5rem_1fr_2.9rem] items-center gap-2 sm:grid-cols-[10.5rem_1fr_3.25rem] sm:gap-3";

export function ShapWaterfall({ contributions }: { contributions: ShapContribution[] }) {
  const rows = [...contributions].sort((a, b) => Math.abs(b.shap) - Math.abs(a.shap));
  const max = Math.max(...rows.map((c) => Math.abs(c.shap)), 1e-6);
  return (
    <div className="space-y-1.5">
      {rows.map((c, i) => {
        const up = c.shap > 0;
        const w = Math.max((Math.abs(c.shap) / max) * 50, 1.5); // % of full track
        const label = featureLabel(c.feature);
        return (
          <div key={c.feature} className={ROW} style={{ animation: `rise 0.5s ${0.04 * i + 0.05}s both` }}>
            <span title={label} className="truncate text-right text-[10.5px] leading-tight text-bone sm:text-[11.5px]">
              {label}
            </span>
            <div className="relative h-5 rounded-md bg-cream-well">
              <div className="absolute left-1/2 top-0 h-full w-px bg-ink-400" />
              <div
                className={`absolute top-1/2 h-3.5 -translate-y-1/2 ${up ? "rounded-r-full bg-coral" : "rounded-l-full bg-mint"}`}
                style={up ? { left: "50%", width: `${w}%` } : { right: "50%", width: `${w}%` }}
              />
            </div>
            <span className={`readout text-right text-[11px] font-semibold ${up ? "text-coral-deep" : "text-mint-deep"}`}>
              {up ? "+" : ""}{c.shap.toFixed(2)}
            </span>
          </div>
        );
      })}
      <div className={`${ROW} pt-2`}>
        <span />
        <div className="hairline flex justify-between pt-2 text-[11px] font-medium text-bone-faint">
          <span className="flex items-center gap-1"><Icon name="arrowDownCircle" size={13} className="text-mint" /> lowers risk</span>
          <span className="flex items-center gap-1">raises risk <Icon name="arrowUpCircle" size={13} className="text-coral" /></span>
        </div>
        <span />
      </div>
    </div>
  );
}
