"use client";

import type { ReliabilityPoints, RocPoints } from "@/lib/types";

const W = 320, H = 320, P = 34;
const sx = (x: number) => P + x * (W - 2 * P);
const sy = (y: number) => H - P - y * (H - 2 * P);

function Axes({ xlabel, ylabel }: { xlabel: string; ylabel: string }) {
  const ticks = [0, 0.25, 0.5, 0.75, 1];
  return (
    <g>
      <rect x={P} y={P} width={W - 2 * P} height={H - 2 * P} fill="none" stroke="rgba(233,228,214,0.08)" />
      {ticks.map((t) => (
        <g key={t}>
          <line x1={sx(t)} y1={P} x2={sx(t)} y2={H - P} stroke="rgba(233,228,214,0.05)" />
          <line x1={P} y1={sy(t)} x2={W - P} y2={sy(t)} stroke="rgba(233,228,214,0.05)" />
          <text x={sx(t)} y={H - P + 14} fontSize="8" fill="#7d7a70" textAnchor="middle" fontFamily="var(--font-mono)">{t}</text>
          <text x={P - 8} y={sy(t) + 3} fontSize="8" fill="#7d7a70" textAnchor="end" fontFamily="var(--font-mono)">{t}</text>
        </g>
      ))}
      <text x={W / 2} y={H - 6} fontSize="8.5" fill="#b6b1a3" textAnchor="middle" fontFamily="var(--font-mono)" letterSpacing="1">{xlabel}</text>
      <text x={12} y={H / 2} fontSize="8.5" fill="#b6b1a3" textAnchor="middle" fontFamily="var(--font-mono)" letterSpacing="1" transform={`rotate(-90 12 ${H / 2})`}>{ylabel}</text>
    </g>
  );
}

function Path({ pts, color, delay = 0 }: { pts: [number, number][]; color: string; delay?: number }) {
  if (!pts.length) return null;
  const d = pts.map((p, i) => `${i === 0 ? "M" : "L"}${sx(p[0]).toFixed(1)},${sy(p[1]).toFixed(1)}`).join(" ");
  return (
    <path
      d={d} fill="none" stroke={color} strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round"
      style={{ strokeDasharray: 1000, strokeDashoffset: 1000, animation: `draw 1.5s ${delay}s ease-out forwards`, filter: `drop-shadow(0 0 6px ${color}66)` }}
    />
  );
}

export function RocCurve({ internal, external }: { internal: RocPoints; external: RocPoints }) {
  const iPts = internal.fpr.map((f, i) => [f, internal.tpr[i]] as [number, number]);
  const ePts = external.fpr.map((f, i) => [f, external.tpr[i]] as [number, number]);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full">
      <Axes xlabel="FALSE POSITIVE RATE" ylabel="TRUE POSITIVE RATE" />
      <line x1={sx(0)} y1={sy(0)} x2={sx(1)} y2={sy(1)} stroke="#3a4250" strokeDasharray="3 4" strokeWidth="1" />
      <Path pts={ePts} color="#f0623a" delay={0.5} />
      <Path pts={iPts} color="#48d6b6" delay={0.1} />
    </svg>
  );
}

export function ReliabilityCurve({ internal, external }: { internal: ReliabilityPoints; external: ReliabilityPoints }) {
  const iPts = internal.prob_pred.map((p, i) => [p, internal.prob_true[i]] as [number, number]);
  const ePts = external.prob_pred.map((p, i) => [p, external.prob_true[i]] as [number, number]);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full">
      <Axes xlabel="MEAN PREDICTED RISK" ylabel="OBSERVED FREQUENCY" />
      <line x1={sx(0)} y1={sy(0)} x2={sx(1)} y2={sy(1)} stroke="#3a4250" strokeDasharray="3 4" strokeWidth="1" />
      <Path pts={ePts} color="#f0623a" delay={0.5} />
      <Path pts={iPts} color="#48d6b6" delay={0.1} />
      {iPts.map((p, i) => <circle key={`i${i}`} cx={sx(p[0])} cy={sy(p[1])} r="2.4" fill="#48d6b6" />)}
      {ePts.map((p, i) => <circle key={`e${i}`} cx={sx(p[0])} cy={sy(p[1])} r="2.4" fill="#f0623a" />)}
    </svg>
  );
}

export function CurveLegend() {
  return (
    <div className="flex items-center justify-center gap-5 pt-1">
      <span className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.14em] text-bone-dim">
        <span className="h-0.5 w-5 rounded bg-veritas" /> MIMIC · internal
      </span>
      <span className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.14em] text-bone-dim">
        <span className="h-0.5 w-5 rounded bg-deceit" /> eICU · external
      </span>
      <span className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.14em] text-bone-faint">
        <span className="h-0.5 w-5 rounded bg-ink-400" style={{ borderTop: "1px dashed #3a4250" }} /> perfect
      </span>
    </div>
  );
}
