"use client";

import { AnimatedNumber } from "@/components/ui";

/** 270° risk arc, teal→amber→red, with a marker at the predicted risk. */
export function RiskGauge({ value, sub = "6-hour sepsis risk" }: { value: number; sub?: string }) {
  const size = 220, cx = size / 2, cy = size / 2, r = 86, sw = 16;
  const start = 135, sweep = 270;          // degrees
  const ang = (start + value * sweep) * (Math.PI / 180);
  const polar = (a: number, rad: number) => [cx + rad * Math.cos(a * Math.PI / 180), cy + rad * Math.sin(a * Math.PI / 180)];
  const arc = (a0: number, a1: number) => {
    const [x0, y0] = polar(a0, r), [x1, y1] = polar(a1, r);
    const large = a1 - a0 > 180 ? 1 : 0;
    return `M ${x0} ${y0} A ${r} ${r} 0 ${large} 1 ${x1} ${y1}`;
  };
  const mx = cx + r * Math.cos(ang), my = cy + r * Math.sin(ang);
  const tone = value >= 0.5 ? "#df5320" : value >= 0.2 ? "#bb7d10" : "#0f9b82";

  return (
    <div className="relative grid place-items-center">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <defs>
          <linearGradient id="risk-grad" x1="0" y1="1" x2="1" y2="0">
            <stop offset="0%" stopColor="#0f9b82" />
            <stop offset="55%" stopColor="#bb7d10" />
            <stop offset="100%" stopColor="#df5320" />
          </linearGradient>
        </defs>
        <path d={arc(start, start + sweep)} fill="none" stroke="#e7e3d6" strokeWidth={sw} strokeLinecap="round" />
        <path
          d={arc(start, start + sweep)} fill="none" stroke="url(#risk-grad)" strokeWidth={sw} strokeLinecap="round"
          style={{ strokeDasharray: 600, strokeDashoffset: 600 - value * 405, transition: "stroke-dashoffset 1s ease-out" }}
        />
        <circle cx={mx} cy={my} r="8" fill={tone} stroke="#ffffff" strokeWidth="3" style={{ transition: "all 1s ease-out" }} />
      </svg>
      <div className="absolute flex flex-col items-center">
        <AnimatedNumber value={value * 100} decimals={1} suffix="%" className="font-display text-4xl font-semibold" />
        <span className="label mt-1">{sub}</span>
      </div>
    </div>
  );
}
