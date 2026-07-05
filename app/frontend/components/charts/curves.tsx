"use client";

import type { ReliabilityPoints, RocPoints } from "@/lib/types";
import { Icon } from "@/components/Icon";

const W = 300, H = 300, P = 32;
const sx = (x: number) => P + x * (W - 2 * P);
const sy = (y: number) => H - P - y * (H - 2 * P);

function Axes({ xlabel, ylabel }: { xlabel: string; ylabel: string }) {
  const ticks = [0, 0.25, 0.5, 0.75, 1];
  return (
    <g>
      <rect x={P} y={P} width={W - 2 * P} height={H - 2 * P} rx="14" fill="#F2F8F5" stroke="#DCE7E2" />
      {ticks.map((t) => (
        <g key={t}>
          <text x={sx(t)} y={H - P + 15} fontSize="8.5" fill="#93A39C" textAnchor="middle" fontFamily="var(--font-mono)">{t}</text>
          <text x={P - 8} y={sy(t) + 3} fontSize="8.5" fill="#93A39C" textAnchor="end" fontFamily="var(--font-mono)">{t}</text>
        </g>
      ))}
      <text x={W / 2} y={H - 4} fontSize="9" fill="#5B6B65" textAnchor="middle" fontFamily="var(--font-display)" fontWeight="600">{xlabel}</text>
      <text x={13} y={H / 2} fontSize="9" fill="#5B6B65" textAnchor="middle" fontFamily="var(--font-display)" fontWeight="600" transform={`rotate(-90 13 ${H / 2})`}>{ylabel}</text>
    </g>
  );
}

function Path({ pts, color, delay = 0 }: { pts: [number, number][]; color: string; delay?: number }) {
  if (!pts.length) return null;
  const d = pts.map((p, i) => `${i === 0 ? "M" : "L"}${sx(p[0]).toFixed(1)},${sy(p[1]).toFixed(1)}`).join(" ");
  return (
    <path
      d={d} fill="none" stroke={color} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round"
      style={{ strokeDasharray: 1000, strokeDashoffset: 1000, animation: `draw 1.3s ${delay}s ease-out forwards` }}
    />
  );
}

export function RocCurve({ internal, external, xLabel, yLabel }: { internal: RocPoints; external: RocPoints; xLabel: string; yLabel: string }) {
  const iPts = internal.fpr.map((f, i) => [f, internal.tpr[i]] as [number, number]);
  const ePts = external.fpr.map((f, i) => [f, external.tpr[i]] as [number, number]);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full">
      <Axes xlabel={xLabel} ylabel={yLabel} />
      <line x1={sx(0)} y1={sy(0)} x2={sx(1)} y2={sy(1)} stroke="#C7D6CF" strokeDasharray="4 4" strokeWidth="1.5" />
      <Path pts={ePts} color="#E8583A" delay={0.5} />
      <Path pts={iPts} color="#0FA383" delay={0.1} />
    </svg>
  );
}

export function ReliabilityCurve({ internal, external, xLabel, yLabel }: { internal: ReliabilityPoints; external: ReliabilityPoints; xLabel: string; yLabel: string }) {
  const iPts = internal.prob_pred.map((p, i) => [p, internal.prob_true[i]] as [number, number]);
  const ePts = external.prob_pred.map((p, i) => [p, external.prob_true[i]] as [number, number]);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full">
      <Axes xlabel={xLabel} ylabel={yLabel} />
      <line x1={sx(0)} y1={sy(0)} x2={sx(1)} y2={sy(1)} stroke="#C7D6CF" strokeDasharray="4 4" strokeWidth="1.5" />
      <Path pts={ePts} color="#E8583A" delay={0.5} />
      <Path pts={iPts} color="#0FA383" delay={0.1} />
      {iPts.map((p, i) => <circle key={`i${i}`} cx={sx(p[0])} cy={sy(p[1])} r="3.2" fill="#0FA383" stroke="white" strokeWidth="1" />)}
      {ePts.map((p, i) => <circle key={`e${i}`} cx={sx(p[0])} cy={sy(p[1])} r="3.2" fill="#E8583A" stroke="white" strokeWidth="1" />)}
    </svg>
  );
}

export function CurveLegend({ home, newHospital, perfect }: { home: string; newHospital: string; perfect: string }) {
  return (
    <div className="flex flex-wrap items-center justify-center gap-4 pt-2">
      <span className="flex items-center gap-1.5 text-[11px] font-medium text-bone-dim">
        <span className="h-2 w-2 rounded-full bg-mint" /> <Icon name="house" size={13} className="text-mint-deep" /> {home}
      </span>
      <span className="flex items-center gap-1.5 text-[11px] font-medium text-bone-dim">
        <span className="h-2 w-2 rounded-full bg-coral" /> <Icon name="building" size={13} className="text-coral-deep" /> {newHospital}
      </span>
      <span className="flex items-center gap-1.5 text-[11px] font-medium text-bone-faint">
        <span className="h-0 w-4 border-t-2 border-dashed border-ink-500" /> {perfect}
      </span>
    </div>
  );
}
