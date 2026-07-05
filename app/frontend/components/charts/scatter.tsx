"use client";

import { Icon, type IconName } from "@/components/Icon";

/** RQ4: each model plotted by how much it leans on measuring habits (x) vs how
 *  much it collapses across hospitals (y). The upward trend IS the finding. */
export function RelianceScatter({
  points, xLabel, yLabel, names,
}: {
  points: { model: string; process_reliance_ratio: number; auroc_drop_pct: number }[];
  xLabel: string; yLabel: string;
  names: { physio: string; obs: string; combined: string };
}) {
  const W = 440, H = 300, P = 44;
  const maxDrop = Math.max(...points.map((p) => p.auroc_drop_pct), 30);
  const sx = (x: number) => P + x * (W - 2 * P);
  const sy = (y: number) => H - P - (y / maxDrop) * (H - 2 * P);
  const colorFor = (m: string) =>
    m.includes("physio") ? "#0FA383" : m.includes("obsproc") ? "#E8583A" : "#DB9A1F";
  const iconFor = (m: string): IconName => (m.includes("physio") ? "sprout" : m.includes("obsproc") ? "clipboard" : "shuffle");
  const niceName = (m: string) =>
    m.includes("physio") ? names.physio : m.includes("obsproc") ? names.obs : names.combined;

  const sorted = [...points].sort((a, b) => a.process_reliance_ratio - b.process_reliance_ratio);
  const trend = sorted.map((p) => [sx(p.process_reliance_ratio), sy(p.auroc_drop_pct)]);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full">
      <rect x={P} y={P} width={W - 2 * P} height={H - 2 * P} rx="14" fill="#F2F8F5" stroke="#DCE7E2" />
      {[0, 0.25, 0.5, 0.75, 1].map((t) => (
        <text key={t} x={sx(t)} y={H - P + 16} fontSize="9" fill="#93A39C" textAnchor="middle" fontFamily="var(--font-mono)">{t}</text>
      ))}
      {[0, 0.5, 1].map((f) => {
        const v = f * maxDrop;
        return <text key={f} x={P - 8} y={sy(v) + 3} fontSize="9" fill="#93A39C" textAnchor="end" fontFamily="var(--font-mono)">{v.toFixed(0)}%</text>;
      })}
      <text x={W / 2} y={H - 6} fontSize="9.5" fill="#5B6B65" textAnchor="middle" fontFamily="var(--font-display)" fontWeight="600">{xLabel}</text>
      <text x={13} y={H / 2} fontSize="9.5" fill="#5B6B65" textAnchor="middle" fontFamily="var(--font-display)" fontWeight="600" transform={`rotate(-90 13 ${H / 2})`}>{yLabel}</text>

      <polyline points={trend.map((p) => p.join(",")).join(" ")} fill="none" stroke="#DB9A1F" strokeWidth="2" strokeDasharray="5 5" opacity="0.55" strokeLinecap="round" />

      {points.map((p, i) => {
        const x = sx(p.process_reliance_ratio), y = sy(p.auroc_drop_pct), c = colorFor(p.model);
        return (
          <g key={p.model} style={{ animation: `pop 0.55s ${0.15 * i + 0.2}s both` }}>
            <circle cx={x} cy={y} r="11" fill={c} opacity="0.16" />
            <circle cx={x} cy={y} r="6.5" fill={c} stroke="#ffffff" strokeWidth="2" />
            <g transform={`translate(${x - 8}, ${y - 30})`}>
              <Icon name={iconFor(p.model)} size={16} color={c} strokeWidth={2.2} />
            </g>
            <text x={x} y={y - 2} fontSize="10" fill={c} textAnchor="middle" fontFamily="var(--font-display)" fontWeight="700">{niceName(p.model)}</text>
            <text x={x} y={y + 20} fontSize="9" fill="#5B6B65" textAnchor="middle" fontFamily="var(--font-mono)">
              {(p.process_reliance_ratio * 100).toFixed(0)}% · −{p.auroc_drop_pct.toFixed(1)}%
            </text>
          </g>
        );
      })}
    </svg>
  );
}
