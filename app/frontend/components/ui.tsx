"use client";

import { useEffect, useRef, useState } from "react";

export function SectionLabel({ children }: { children: React.ReactNode }) {
  return <div className="eyebrow mb-3">{children}</div>;
}

export function Tag({ children, tone = "neutral" }: { children: React.ReactNode; tone?: "neutral" | "veritas" | "deceit" | "sun" }) {
  const c =
    tone === "veritas" ? "border-mint/40 text-mint-deep bg-mint-soft"
    : tone === "deceit" ? "border-coral/40 text-coral-deep bg-coral-soft"
    : tone === "sun" ? "border-sun/40 text-sun bg-sun-soft"
    : "border-ink-400/70 text-bone-dim bg-white";
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-pill border px-3 py-1 font-display text-[12px] font-semibold ${c}`}>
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

    // rAF is suspended in hidden/background tabs and when the user asks for
    // reduced motion — in those cases the tween would never run and the readout
    // would be stuck on the previous value. Commit the number directly instead.
    const reduced = typeof window !== "undefined"
      && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if ((typeof document !== "undefined" && document.hidden) || reduced) {
      setDisplay(to);
      fromRef.current = to;
      return;
    }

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
