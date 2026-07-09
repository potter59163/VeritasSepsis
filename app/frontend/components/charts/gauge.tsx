"use client";

import { AnimatedNumber } from "@/components/ui";
import { Icon, type IconName } from "@/components/Icon";
import { riskPct } from "@/lib/format";

/** 270° risk arc, mint→sun→coral, with a friendly marker at the predicted risk. */
export function RiskGauge({ value, sub = "6-hour risk" }: { value: number; sub?: string }) {
  const size = 220, cx = size / 2, cy = size / 2, r = 86, sw = 18;
  const start = 135, sweep = 270;          // degrees
  const ang = (start + value * sweep) * (Math.PI / 180);
  const polar = (a: number, rad: number) => [cx + rad * Math.cos(a * Math.PI / 180), cy + rad * Math.sin(a * Math.PI / 180)];
  const arc = (a0: number, a1: number) => {
    const [x0, y0] = polar(a0, r), [x1, y1] = polar(a1, r);
    const large = a1 - a0 > 180 ? 1 : 0;
    return `M ${x0} ${y0} A ${r} ${r} 0 ${large} 1 ${x1} ${y1}`;
  };
  const mx = cx + r * Math.cos(ang), my = cy + r * Math.sin(ang);
  const tone = value >= 0.5 ? "#E8583A" : value >= 0.2 ? "#DB9A1F" : "#0FA383";
  const face: IconName = value >= 0.5 ? "frown" : value >= 0.2 ? "meh" : "smile";

  return (
    <div className="relative grid place-items-center">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <defs>
          <linearGradient id="risk-grad" x1="0" y1="1" x2="1" y2="0">
            <stop offset="0%" stopColor="#0FA383" />
            <stop offset="55%" stopColor="#DB9A1F" />
            <stop offset="100%" stopColor="#E8583A" />
          </linearGradient>
        </defs>
        <path d={arc(start, start + sweep)} fill="none" stroke="#EFEADC" strokeWidth={sw} strokeLinecap="round" />
        <path
          d={arc(start, start + sweep)} fill="none" stroke="url(#risk-grad)" strokeWidth={sw} strokeLinecap="round"
          style={{ strokeDasharray: 600, strokeDashoffset: 600 - value * 405, transition: "stroke-dashoffset 1s ease-out" }}
        />
        <circle cx={mx} cy={my} r="9" fill="white" style={{ transition: "all 1s ease-out" }} />
        <circle cx={mx} cy={my} r="6" fill={tone} style={{ transition: "all 1s ease-out" }} />
      </svg>
      <div className="absolute flex flex-col items-center">
        <Icon name={face} size={22} style={{ color: tone }} />
        {value >= 0.995 || value <= 0.005 ? (
          <span className="font-display text-3xl font-bold text-bone">{riskPct(value)}</span>
        ) : (
          <AnimatedNumber value={value * 100} decimals={1} suffix="%" className="font-display text-3xl font-bold text-bone" />
        )}
        <span className="label mt-0.5">{sub}</span>
      </div>
    </div>
  );
}
