"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLang, LanguageToggle } from "@/lib/i18n";
import { Icon, type IconName } from "@/components/Icon";

const LINKS: { href: string; key: string; icon: IconName }[] = [
  { href: "/", key: "nav.home", icon: "stethoscope" },
  { href: "/cheating", key: "nav.cheating", icon: "film" },
  { href: "/features", key: "nav.features", icon: "sparkles" },
];

export function Nav() {
  const path = usePathname();
  const { t } = useLang();
  return (
    <div className="sticky top-3 z-50 px-3 sm:top-4 sm:px-5">
      <header className="nav-float mx-auto max-w-6xl rounded-pill border border-ink-400/70 bg-white/90 shadow-card backdrop-blur-md">
        <nav className="flex items-center justify-between gap-4 px-4 py-2 sm:px-5">
          <Link href="/" className="flex items-center gap-2.5">
            <Mark />
            <div className="leading-none">
              <div className="font-display text-[18px] font-semibold tracking-tight text-bone sm:text-[19px]">
                Veritas<span className="text-mint">Sepsis</span>
              </div>
              <div className="hidden text-[11px] text-bone-faint sm:block">{t("nav.tagline")}</div>
            </div>
          </Link>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 rounded-pill bg-cream-well p-1">
              {LINKS.map((l) => {
                const active = l.href === "/" ? path === "/" : path.startsWith(l.href);
                return (
                  <Link
                    key={l.href}
                    href={l.href}
                    aria-current={active ? "page" : undefined}
                    className={`flex items-center gap-1.5 rounded-pill px-3.5 py-1.5 font-display text-[13px] font-semibold transition-all sm:px-4 ${
                      active ? "bg-mint-deep text-white shadow-mint-glow" : "text-bone-dim hover:text-mint-deep"
                    }`}
                  >
                    <Icon name={l.icon} size={16} />
                    <span className="hidden sm:inline">{t(l.key)}</span>
                  </Link>
                );
              })}
            </div>
            <LanguageToggle />
          </div>
        </nav>
      </header>
    </div>
  );
}

function Mark() {
  return (
    <span className="relative grid h-9 w-9 place-items-center rounded-full bg-mint-soft">
      <svg width="20" height="20" viewBox="0 0 22 22" fill="none">
        <path
          d="M1 12 H5 L7 5 L10 17 L12.5 9 L14 12 H21"
          stroke="currentColor"
          className="text-mint-deep"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}
