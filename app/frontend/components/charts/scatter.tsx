"use client";

/** RQ4: each model plotted by how much it leans on the measurement process
 *  (x) vs how much it collapses across hospitals (y). The upward trend IS the
 *  finding — reliance on observation-process predicts the cross-hospital drop. */
export function RelianceScatter({
  points,
}: { points: { model: string; process_reliance_ratio: number; auroc_drop_pct: number }[] }) {
  const W = 460, H = 300, P = 46;
  const maxDrop = Math.max(...points.map((p) => p.auroc_drop_pct), 30);
  const sx = (x: number) => P + x * (W - 2 * P);
  const sy = (y: number) => H - P - (y / maxDrop) * (H - 2 * P);
  const colorFor = (m: string) =>
    m.includes("physio") ? "#0f9b82" : m.includes("obsproc") ? "#df5320" : "#bb7d10";
  const niceName = (m: string) =>
    m.includes("physio") ? "Physiology" : m.includes("obsproc") ? "Observation-process" : "Combined";

  const sorted = [...points].sort((a, b) => a.process_reliance_ratio - b.process_reliance_ratio);
  const trend = sorted.map((p) => [sx(p.process_reliance_ratio), sy(p.auroc_drop_pct)]);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full">
      <rect x={P} y={P} width={W - 2 * P} height={H - 2 * P} fill="none" stroke="rgba(26,32,43,0.08)" />
      {[0, 0.25, 0.5, 0.75, 1].map((t) => (
        <g key={t}>
          <text x={sx(t)} y={H - P + 16} fontSize="9" fill="#878d96" textAnchor="middle" fontFamily="var(--font-mono)">{t}</text>
          <line x1={sx(t)} y1={P} x2={sx(t)} y2={H - P} stroke="rgba(26,32,43,0.04)" />
        </g>
      ))}
      {[0, 0.5, 1].map((f) => {
        const v = f * maxDrop;
        return <text key={f} x={P - 8} y={sy(v) + 3} fontSize="9" fill="#878d96" textAnchor="end" fontFamily="var(--font-mono)">{v.toFixed(0)}%</text>;
      })}
      <text x={W / 2} y={H - 8} fontSize="9.5" fill="#515863" textAnchor="middle" fontFamily="var(--font-mono)" letterSpacing="1">PROCESS-RELIANCE RATIO  ( Σ|SHAP|ₒᵦₛ / Σ|SHAP| )</text>
      <text x={14} y={H / 2} fontSize="9.5" fill="#515863" textAnchor="middle" fontFamily="var(--font-mono)" letterSpacing="1" transform={`rotate(-90 14 ${H / 2})`}>AUROC DROP MIMIC→eICU</text>

      <polyline points={trend.map((p) => p.join(",")).join(" ")} fill="none" stroke="#bb7d10" strokeWidth="1.4" strokeDasharray="4 4" opacity="0.6" />

      {points.map((p, i) => {
        const x = sx(p.process_reliance_ratio), y = sy(p.auroc_drop_pct), c = colorFor(p.model);
        return (
          <g key={p.model} style={{ animation: `rise 0.6s ${0.15 * i + 0.2}s both` }}>
            <circle cx={x} cy={y} r="9" fill={c} opacity="0.18" />
            <circle cx={x} cy={y} r="5.5" fill={c} stroke="#ffffff" strokeWidth="1.5" />
            <text x={x} y={y - 14} fontSize="10" fill={c} textAnchor="middle" fontFamily="var(--font-sans)" fontWeight="600">{niceName(p.model)}</text>
            <text x={x} y={y + 20} fontSize="9" fill="#515863" textAnchor="middle" fontFamily="var(--font-mono)">
              {(p.process_reliance_ratio * 100).toFixed(0)}% · −{p.auroc_drop_pct.toFixed(1)}%
            </text>
          </g>
        );
      })}
    </svg>
  );
}
