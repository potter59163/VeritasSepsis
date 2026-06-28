"use client";

import { useEffect, useRef, useState } from "react";

export function SectionLabel({ children }: { children: React.ReactNode }) {
  return <div className="label-veritas mb-3">{children}</div>;
}

export function Tag({ children, tone = "neutral" }: { children: React.ReactNode; tone?: "neutral" | "veritas" | "deceit" }) {
  const c =
    tone === "veritas" ? "border-veritas/40 text-veritas bg-veritas/5"
    : tone === "deceit" ? "border-deceit/40 text-deceit bg-deceit/5"
    : "border-ink-400/70 text-bone-dim bg-ink-700/50";
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-[10px] uppercase tracking-[0.16em] ${c}`}>
      {children}
    </span>
  );
}

/** Counts a number up/down when it enters view or when `value` changes. */
export function AnimatedNumber({
  value, decimals = 0, suffix = "", prefix = "", duration = 900, className = "",
}: { value: number; decimals?: number; suffix?: string; prefix?: string; duration?: number; className?: string }) {
  const [display, setDisplay] = useState(value);
  const fromRef = useRef(value);
  const rafRef = useRef<number>();

  useEffect(() => {
    const from = fromRef.current;
    const to = value;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(from + (to - from) * eased);
      if (t < 1) rafRef.current = requestAnimationFrame(tick);
      else fromRef.current = to;
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => { if (rafRef.current) cancelAnimationFrame(rafRef.current); };
  }, [value, duration]);

  return (
    <span className={`readout ${className}`}>
      {prefix}{display.toFixed(decimals)}{suffix}
    </span>
  );
}

/** Reveal children once they scroll into view. */
export function Reveal({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([e]) => { if (e.isIntersecting) { setShown(true); io.disconnect(); } },
      { threshold: 0.18 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={ref} className={`${className} transition-all duration-700 ${shown ? "opacity-100 translate-y-0" : "opacity-0 translate-y-5"}`}>
      {children}
    </div>
  );
}
