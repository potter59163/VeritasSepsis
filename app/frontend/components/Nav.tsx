"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/", label: "Overview", idx: "00" },
  { href: "/predict", label: "Predict", idx: "01" },
  { href: "/trust", label: "Cross-Hospital Trust", idx: "02" },
  { href: "/cheating-ai", label: "The Cheating AI", idx: "03" },
];

export function Nav() {
  const path = usePathname();
  return (
    <header className="sticky top-0 z-50 border-b border-ink-400/40 bg-ink-900/80 backdrop-blur-md">
      <nav className="mx-auto flex max-w-7xl items-center justify-between gap-6 px-6 py-3.5">
        <Link href="/" className="group flex items-center gap-3">
          <Mark />
          <div className="leading-none">
            <div className="font-display text-[19px] font-semibold tracking-tight text-bone">
              Veritas<span className="italic text-veritas">Sepsis</span>
            </div>
            <div className="label mt-1 hidden sm:block">Proof of trust for medical AI</div>
          </div>
        </Link>

        <div className="flex items-center gap-1">
          {LINKS.map((l) => {
            const active = l.href === "/" ? path === "/" : path.startsWith(l.href);
            return (
              <Link
                key={l.href}
                href={l.href}
                className={`group relative hidden items-baseline gap-2 rounded-lg px-3 py-2 transition-colors md:flex ${
                  active ? "text-bone" : "text-bone-faint hover:text-bone-dim"
                }`}
              >
                <span className="font-mono text-[9px] tracking-widest text-veritas/70">{l.idx}</span>
                <span className="text-[13px] font-medium">{l.label}</span>
                {active && (
                  <span className="absolute inset-x-3 -bottom-px h-px bg-gradient-to-r from-transparent via-veritas to-transparent" />
                )}
              </Link>
            );
          })}
        </div>
      </nav>

      {/* mobile bar */}
      <div className="flex items-center gap-1 overflow-x-auto px-4 pb-2 md:hidden">
        {LINKS.map((l) => {
          const active = l.href === "/" ? path === "/" : path.startsWith(l.href);
          return (
            <Link
              key={l.href}
              href={l.href}
              className={`whitespace-nowrap rounded-md px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.14em] ${
                active ? "bg-veritas/10 text-veritas" : "text-bone-faint"
              }`}
            >
              {l.label}
            </Link>
          );
        })}
      </div>
    </header>
  );
}

function Mark() {
  // a pulse-line crossing into a flatline split: "the truth in the signal"
  return (
    <span className="relative grid h-9 w-9 place-items-center rounded-lg border border-veritas/30 bg-veritas/5">
      <svg width="22" height="22" viewBox="0 0 22 22" fill="none">
        <path
          d="M1 12 H5 L7 5 L10 17 L12.5 9 L14 12 H21"
          stroke="currentColor"
          className="text-veritas"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}
