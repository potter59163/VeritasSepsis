"use client";

import Link from "next/link";
import leadData from "@/data/lead_time.json";
import robustData from "@/data/robustness.json";
import type { LeadTime, Robustness, RobustPoint } from "@/lib/types";
import { SectionLabel, AnimatedNumber } from "@/components/ui";
import { Info } from "@/components/Info";
import { Icon, type IconName } from "@/components/Icon";
import { useLang, Rich } from "@/lib/i18n";
import { pct, f3 } from "@/lib/format";

const lead = leadData as unknown as LeadTime;
const robust = robustData as unknown as Robustness;

/** This page answers "how does it work, how early does it warn, does it hold up
 *  under bad data". The cross-hospital / cheating-model evidence lives on its
 *  own page (/cheating) and is deliberately NOT repeated here — it used to be
 *  duplicated from the synthetic demo set, which contradicted the real numbers. */
const SECTIONS: { id: string; icon: IconName; key: string }[] = [
  { id: "how", icon: "puzzle", key: "feat.how.title" },
  { id: "lead", icon: "clock", key: "feat.lead.kicker" },
  { id: "robust", icon: "shieldCheck", key: "feat.robust.kicker" },
];

const HOW_ICONS: IconName[] = ["stethoscope", "branch", "building", "search"];

export default function FeaturesPage() {
  const { t } = useLang();

  return (
    <div className="mx-auto max-w-6xl px-5 py-10">
      {/* ── Hero ── */}
      <header className="stagger mb-8 max-w-2xl">
        <div className="chip mb-4 w-fit !py-1 !text-xs"><Icon name="search" size={14} className="text-mint" /> {t("feat.hero.eyebrow")}</div>
        <h1 className="font-display text-[30px] font-bold leading-[1.2] text-bone md:text-[42px]">{t("feat.hero.title")}</h1>
        <p className="mt-3 text-base leading-relaxed text-bone-dim md:text-lg">{t("feat.hero.sub")}</p>
      </header>

      {/* jump nav */}
      <nav className="mb-10 flex flex-wrap gap-2">
        {SECTIONS.map((s) => (
          <a key={s.id} href={`#${s.id}`} className="chip !py-1.5"><Icon name={s.icon} size={15} className="text-mint" /> {t(s.key)}</a>
        ))}
      </nav>

      <HowItWorks />
      <LeadTimeSection />
      <RobustnessSection />
      <CheatingLink />
      <HonestNote />
    </div>
  );
}

function HowItWorks() {
  const { t } = useLang();
  return (
    <section id="how" className="mb-16 scroll-mt-20">
      <SectionLabel>{t("feat.how.title")}</SectionLabel>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {["s1", "s2", "s3", "s4"].map((s, i) => (
          <div key={s} className="card card-pad">
            <div className="grid h-11 w-11 place-items-center rounded-full bg-mint-soft">
              <Icon name={HOW_ICONS[i]} size={20} className="text-mint-deep" />
            </div>
            <h3 className="mt-3 font-display text-lg font-bold text-bone">{t(`feat.how.${s}.t`)}</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-bone-dim">{t(`feat.how.${s}.b`)}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

function LeadTimeSection() {
  const { t } = useLang();
  const m = lead.models.physio_only["0.2"];   // physiology model, watch-level alert
  const MAXH = 10;
  const bars = Array.from({ length: MAXH }, (_, i) => {
    const h = i + 1;
    const n = h < MAXH
      ? (m.histogram[String(h)] ?? 0)
      : Object.entries(m.histogram).reduce((s, [k, v]) => (+k >= MAXH ? s + v : s), 0);
    return { h, n, plus: h === MAXH, early: h >= 6 };
  });
  const maxN = Math.max(...bars.map((b) => b.n), 1);

  return (
    <section id="lead" className="mb-16 scroll-mt-20">
      <SectionLabel>{t("feat.lead.kicker")}</SectionLabel>
      <h2 className="font-display text-2xl font-bold text-bone md:text-3xl">{t("feat.lead.title")}</h2>
      <p className="mt-3 max-w-2xl text-bone-dim"><Rich k="feat.lead.lede" /></p>

      <div className="mt-6 grid gap-5 lg:grid-cols-[0.85fr_1.15fr]">
        <div className="card card-pad">
          <div className="flex items-end gap-2">
            <span className="readout text-5xl font-bold text-mint-deep">
              <AnimatedNumber value={m.median_lead_h} decimals={0} />
            </span>
            <span className="mb-1.5 font-display text-lg font-semibold text-bone-dim">{t("feat.lead.hours")}</span>
          </div>
          <p className="label mt-1">{t("feat.lead.median")}</p>
          <div className="hairline mt-4 grid grid-cols-3 gap-3 pt-4">
            <MiniStat v={`${m.mean_lead_h.toFixed(1)}${t("feat.lead.h")}`} k={t("feat.lead.mean")} />
            <MiniStat v={pct(m.detection_rate, 0)} k={t("feat.lead.detect")} />
            <MiniStat v={pct(m.pct_ge_6h, 0)} k={t("feat.lead.early6")} />
          </div>
        </div>

        <div className="card card-pad">
          <div className="flex items-center"><SectionLabel>{t("feat.lead.hist.title")}</SectionLabel><Info text={t("feat.lead.hist.tip")} /></div>
          {/* bars: each column is full-height so the % height resolves correctly */}
          <div className="mt-5 flex h-40 items-end gap-1.5">
            {bars.map((b) => (
              <div key={b.h} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
                <span className="readout text-[10px] font-semibold text-bone-faint">{b.n || ""}</span>
                <div
                  className="w-full rounded-t-md transition-all duration-700"
                  style={{ height: `${Math.max(3, (b.n / maxN) * 88)}%`, background: b.early ? "#0FA383" : "#CFE8DF" }}
                  title={`${b.plus ? MAXH + "+" : b.h}h · ${b.n}`}
                />
              </div>
            ))}
          </div>
          {/* x-axis hour labels aligned under each bar */}
          <div className="mt-1.5 flex gap-1.5">
            {bars.map((b) => (
              <span key={b.h} className="readout flex-1 text-center text-[10px] text-bone-faint">{b.plus ? `${MAXH}+` : b.h}</span>
            ))}
          </div>
          <div className="mt-2 flex items-center justify-between">
            <span className="label">{t("feat.lead.hist.x")}</span>
            <span className="flex items-center gap-1.5 text-[11px] font-medium text-mint-deep">
              <span className="h-2.5 w-2.5 rounded-full bg-mint" /> {t("feat.lead.hist.legend")}
            </span>
          </div>
        </div>
      </div>
      <p className="mt-3 text-sm text-bone-faint">{t("feat.lead.note")}</p>
    </section>
  );
}

function MiniStat({ v, k }: { v: string; k: string }) {
  return (
    <div>
      <div className="readout text-lg font-bold text-bone">{v}</div>
      <div className="label mt-0.5 leading-tight">{k}</div>
    </div>
  );
}

function RobustnessSection() {
  const { t } = useLang();
  const cards: { key: string; icon: IconName; series: RobustPoint[]; fmtLevel: (l: number) => string }[] = [
    { key: "missing", icon: "search", series: robust.corruptions.missing, fmtLevel: (l) => `${Math.round(l * 100)}%` },
    { key: "noise", icon: "activity", series: robust.corruptions.noise, fmtLevel: (l) => `${l}×` },
    { key: "error", icon: "alertTriangle", series: robust.corruptions.error, fmtLevel: (l) => `${Math.round(l * 100)}%` },
  ];
  return (
    <section id="robust" className="mb-16 scroll-mt-20">
      <SectionLabel>{t("feat.robust.kicker")}</SectionLabel>
      <h2 className="font-display text-2xl font-bold text-bone md:text-3xl">{t("feat.robust.title")}</h2>
      <p className="mt-3 max-w-2xl text-bone-dim"><Rich k="feat.robust.lede" /></p>

      <div className="mt-6 grid gap-4 md:grid-cols-3">
        {cards.map((c) => {
          const first = c.series[0].auroc;
          const last = c.series[c.series.length - 1];
          return (
            <div key={c.key} className="card card-pad">
              <div className="flex items-center gap-2">
                <div className="grid h-8 w-8 place-items-center rounded-full bg-mint-soft">
                  <Icon name={c.icon} size={15} className="text-mint-deep" />
                </div>
                <h3 className="font-display text-base font-bold text-bone">{t(`feat.robust.${c.key}.t`)}</h3>
              </div>
              <p className="mt-1.5 text-xs text-bone-faint">{t(`feat.robust.${c.key}.x`)}</p>
              <DegradeChart series={c.series} fmtLevel={c.fmtLevel} />
              <div className="mt-2 flex items-baseline justify-between">
                <span className="label">{t("feat.robust.yaxis")}</span>
                <span className="readout text-sm font-semibold">
                  <span className="text-mint-deep">{f3(first)}</span>
                  <span className="text-bone-faint"> → </span>
                  <span className={last.auroc >= 0.85 ? "text-mint-deep" : "text-sun"}>{f3(last.auroc)}</span>
                  <span className="text-bone-faint"> @ {c.fmtLevel(last.level)}</span>
                </span>
              </div>
            </div>
          );
        })}
      </div>
      <p className="mt-3 text-sm text-bone-faint">{t("feat.robust.note")}</p>
    </section>
  );
}

/** Mini line chart: AUROC (y, 0.5–1.0) vs corruption level (x). Shows the curve
 *  staying high — "bends, not snaps". */
function DegradeChart({ series, fmtLevel }: { series: RobustPoint[]; fmtLevel: (l: number) => string }) {
  const W = 260, H = 96, padX = 6, padTop = 8, padBot = 18;
  const n = series.length;
  const x = (i: number) => padX + (i / (n - 1)) * (W - 2 * padX);
  const y = (a: number) => padTop + (1 - (a - 0.5) / 0.5) * (H - padTop - padBot); // 0.5→bottom, 1.0→top
  const pts = series.map((p, i) => `${x(i)},${y(p.auroc)}`).join(" ");
  const area = `${x(0)},${H - padBot} ${pts} ${x(n - 1)},${H - padBot}`;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="mt-3 w-full" role="img">
      {[0.5, 0.75, 1.0].map((g) => (
        <line key={g} x1={padX} x2={W - padX} y1={y(g)} y2={y(g)} stroke="#EFEADC" strokeWidth={1} />
      ))}
      <polygon points={area} fill="#0FA383" opacity={0.08} />
      <polyline points={pts} fill="none" stroke="#0FA383" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
      {series.map((p, i) => (
        <g key={i}>
          <circle cx={x(i)} cy={y(p.auroc)} r={2.6} fill="#0FA383" />
          <text x={x(i)} y={H - 5} textAnchor="middle" className="fill-bone-faint" style={{ fontSize: 8 }}>{fmtLevel(p.level)}</text>
        </g>
      ))}
    </svg>
  );
}

/** Pointer to the cross-hospital evidence, which lives on its own page so the
 *  numbers are stated once, from the real validation run. */
function CheatingLink() {
  const { t } = useLang();
  return (
    <Link
      href="/cheating"
      className="card card-pad group mb-16 flex flex-col items-start gap-3 border-2 border-coral/30 bg-coral-soft/20 transition-transform hover:-translate-y-0.5 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex items-start gap-3">
        <Icon name="film" size={22} className="mt-0.5 shrink-0 text-coral-deep" />
        <div>
          <div className="eyebrow !text-coral-deep">{t("feat.cheatlink.kicker")}</div>
          <h3 className="mt-1 font-display text-lg font-bold text-bone">{t("feat.cheatlink.title")}</h3>
          <p className="mt-1 max-w-xl text-sm text-bone-dim">{t("feat.cheatlink.body")}</p>
        </div>
      </div>
      <span className="btn btn-primary btn-sm shrink-0">{t("feat.cheatlink.cta")}</span>
    </Link>
  );
}

function HonestNote() {
  const { t } = useLang();
  return (
    <section className="card card-pad border-2 border-sun/30 bg-sun-soft/40">
      <div className="eyebrow flex items-center gap-1.5 !text-sun"><Icon name="heart" size={14} /> {t("feat.note.title")}</div>
      <p className="mt-2 text-sm leading-relaxed text-bone-dim">{t("feat.note.body")}</p>
      <Link href="/" className="btn btn-primary btn-sm mt-4 w-fit">{t("feat.cta")}</Link>
    </section>
  );
}
