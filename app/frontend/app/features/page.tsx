"use client";

import { useState } from "react";
import Link from "next/link";
import cheatingData from "@/data/cheating_ai.json";
import shapData from "@/data/shap_global.json";
import leadData from "@/data/lead_time.json";
import robustData from "@/data/robustness.json";
import realValidationData from "@/data/real_validation.json";
import type { CheatingAi, ModelName, LeadTime, Robustness, RobustPoint, RealValidation } from "@/lib/types";
import { RocCurve, ReliabilityCurve, CurveLegend } from "@/components/charts/curves";
import { RelianceScatter } from "@/components/charts/scatter";
import { SectionLabel, Tag, AnimatedNumber } from "@/components/ui";
import { Info } from "@/components/Info";
import { Icon, type IconName } from "@/components/Icon";
import { useLang, Rich } from "@/lib/i18n";
import { featureLabel, pct, f3, f4 } from "@/lib/format";

const data = cheatingData as unknown as CheatingAi;
const shap = shapData as any;
const lead = leadData as unknown as LeadTime;
const robust = robustData as unknown as Robustness;
const real = realValidationData as unknown as RealValidation;
const ORDER: ModelName[] = ["physio_only", "obsproc_only", "combined"];
const MODEL_KEY: Record<ModelName, string> = {
  physio_only: "model.physio", obsproc_only: "model.obs", combined: "model.combined",
};
const SELECT_KEY: Record<ModelName, string> = {
  physio_only: "feat.trust.selectPhysio", obsproc_only: "feat.trust.selectObs", combined: "feat.trust.selectCombined",
};

const SECTIONS: { id: string; icon: IconName; key: string }[] = [
  { id: "how", icon: "puzzle", key: "feat.how.title" },
  { id: "lead", icon: "clock", key: "feat.lead.kicker" },
  { id: "trust", icon: "building", key: "feat.trust.kicker" },
  { id: "real", icon: "shieldCheck", key: "feat.real.kicker" },
  { id: "cheat", icon: "film", key: "feat.cheat.kicker" },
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
      <TrustSection />
      <RealValidationSection />
      <CheatSection />
      <RobustnessSection />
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

function TrustSection() {
  const { t } = useLang();
  const [model, setModel] = useState<ModelName>("obsproc_only");
  const m = data.models[model];

  return (
    <section id="trust" className="mb-16 scroll-mt-20">
      <SectionLabel>{t("feat.trust.kicker")}</SectionLabel>
      <h2 className="font-display text-2xl font-bold text-bone md:text-3xl">{t("feat.trust.title")}</h2>
      <p className="mt-3 max-w-2xl text-bone-dim"><Rich k="feat.trust.lede" /></p>

      <div className="card mt-6 flex flex-wrap items-center gap-x-8 gap-y-3 p-5">
        <Meta icon="house" k={t("feat.trust.internal")} v={t("feat.trust.prev", { ds: "MIMIC-IV", p: pct(data.meta.internal_prevalence, 1) })} />
        <Meta icon="building" k={t("feat.trust.external")} v={t("feat.trust.prev", { ds: "eICU", p: pct(data.meta.external_prevalence, 1) })} />
        <Meta icon="clock" k="" v={t("feat.trust.horizon.v", { h: data.meta.prediction_horizon_h })} />
        <span className="text-sm text-bone-faint">{t("feat.trust.prevNote")}</span>
      </div>

      <div className="mb-6 mt-5 flex flex-wrap gap-2">
        {ORDER.map((name) => (
          <button key={name} onClick={() => setModel(name)} aria-pressed={model === name} className={`chip ${model === name ? "chip-active" : ""}`}>
            {t(SELECT_KEY[name])}
          </button>
        ))}
      </div>

      <p className="mb-3 text-sm text-bone-dim"><Rich k="feat.trust.howread" /></p>
      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard label="AUROC" tip={t("g.auroc")} internal={m.internal.auroc} external={m.external.auroc} fmt={f3} drop={m.auroc_drop_pct} />
        <MetricCard label="AUPRC" tip={t("g.auprc")} internal={m.internal.auprc} external={m.external.auprc} fmt={f3} drop={m.auprc_drop_pct} />
        <MetricCard label="ECE" tip={t("g.ece")} internal={m.internal.ece} external={m.external.ece} fmt={f3} lowerBetter />
        <MetricCard label="Brier" tip={t("g.brier")} internal={m.internal.brier} external={m.external.brier} fmt={f4} lowerBetter />
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <div className="card card-pad">
          <div className="mb-1 flex items-center justify-between">
            <SectionLabel>{t("feat.trust.roc")}</SectionLabel>
            <Tag tone={m.auroc_drop_pct > 15 ? "deceit" : "veritas"}>−{m.auroc_drop_pct.toFixed(1)}%</Tag>
          </div>
          <RocCurve internal={m.roc.internal} external={m.roc.external} xLabel={t("feat.chart.roc.x")} yLabel={t("feat.chart.roc.y")} />
          <CurveLegend home={t("feat.legend.home")} newHospital={t("feat.legend.new")} perfect={t("feat.legend.perfect")} />
        </div>
        <div className="card card-pad">
          <div className="mb-1 flex items-center justify-between">
            <SectionLabel>{t("feat.trust.calib")}</SectionLabel>
            <Tag tone={m.ece_increase > 0.01 ? "deceit" : "veritas"}>+{(m.ece_increase * 100).toFixed(1)}pp</Tag>
          </div>
          <ReliabilityCurve internal={m.reliability.internal} external={m.reliability.external} xLabel={t("feat.chart.calib.x")} yLabel={t("feat.chart.calib.y")} />
          <CurveLegend home={t("feat.legend.home")} newHospital={t("feat.legend.new")} perfect={t("feat.legend.perfect")} />
          <p className="mt-3 text-sm text-bone-dim">{t("feat.trust.calib.body")}</p>
        </div>
      </div>

      <div className="card card-pad mt-5 overflow-x-auto">
        <SectionLabel>{t("feat.trust.table")}</SectionLabel>
        <table className="w-full min-w-[600px] border-collapse text-sm">
          <thead>
            <tr className="label">
              <th className="py-2 text-left">{t("feat.trust.col.model")}</th>
              <th className="py-2 text-right">{t("feat.trust.col.auroc")}</th>
              <th className="py-2 text-right">{t("feat.trust.col.drop")}</th>
              <th className="py-2 text-right">{t("feat.trust.col.ece")}</th>
              <th className="py-2 text-right">{t("feat.trust.col.reliance")}</th>
            </tr>
          </thead>
          <tbody>
            {ORDER.map((name) => {
              const x = data.models[name];
              const danger = x.auroc_drop_pct > 15;
              return (
                <tr key={name} className="border-t border-ink-400/50">
                  <td className="py-3 text-left font-medium text-bone">{t(MODEL_KEY[name])}</td>
                  <td className="readout py-3 text-right text-bone-dim">
                    <span className="text-mint-deep">{f3(x.internal.auroc)}</span> → <span className="text-coral-deep">{f3(x.external.auroc)}</span>
                  </td>
                  <td className={`readout py-3 text-right font-semibold ${danger ? "text-coral-deep" : "text-mint-deep"}`}>−{x.auroc_drop_pct.toFixed(1)}%</td>
                  <td className="readout py-3 text-right text-bone-dim">{f3(x.internal.ece)} → {f3(x.external.ece)}</td>
                  <td className="py-3 text-right"><RelianceBar v={x.process_reliance_ratio} /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function RealValidationSection() {
  const { t } = useLang();
  return (
    <section id="real" className="mb-16 scroll-mt-20">
      <SectionLabel>{t("feat.real.kicker")}</SectionLabel>
      <h2 className="font-display text-2xl font-bold text-bone md:text-3xl">{t("feat.real.title")}</h2>
      <p className="mt-3 max-w-2xl text-bone-dim"><Rich k="feat.real.lede" /></p>

      <div className="card mt-6 flex flex-wrap items-center gap-x-8 gap-y-3 p-5">
        <Meta icon="house" k={t("feat.trust.internal")} v={`MIMIC-IV — ${real.meta.n_internal_stays.toLocaleString()} ${t("feat.real.stays")}`} />
        <Meta icon="building" k={t("feat.trust.external")} v={`eICU — ${real.meta.n_external_stays.toLocaleString()} ${t("feat.real.stays")}`} />
        <Meta icon="clock" k="" v={t("feat.trust.horizon.v", { h: real.meta.prediction_horizon_h })} />
      </div>

      <div className="mt-5 card card-pad overflow-x-auto">
        <SectionLabel>{t("feat.trust.table")}</SectionLabel>
        <table className="w-full min-w-[600px] border-collapse text-sm">
          <thead>
            <tr className="label">
              <th className="py-2 text-left">{t("feat.trust.col.model")}</th>
              <th className="py-2 text-right">{t("feat.trust.col.auroc")}</th>
              <th className="py-2 text-right">{t("feat.trust.col.drop")}</th>
              <th className="py-2 text-right">{t("feat.trust.col.f1")}</th>
              <th className="py-2 text-right">{t("feat.trust.col.reliance")}</th>
            </tr>
          </thead>
          <tbody>
            {ORDER.map((name) => {
              const m = real.models[name];
              const danger = m.auroc_drop_pct > 20;
              return (
                <tr key={name} className="border-t border-ink-400/50">
                  <td className="py-3 text-left font-medium text-bone">{t(MODEL_KEY[name])}</td>
                  <td className="readout py-3 text-right text-bone-dim">
                    <span className="text-mint-deep">{f3(m.internal.auroc)}</span> → <span className="text-coral-deep">{f3(m.external.auroc)}</span>
                  </td>
                  <td className={`readout py-3 text-right font-semibold ${danger ? "text-coral-deep" : "text-mint-deep"}`}>−{m.auroc_drop_pct.toFixed(1)}%</td>
                  <td className="readout py-3 text-right text-bone-dim">
                    {m.internal.best_f1 != null && m.external.best_f1 != null
                      ? <><span className="text-mint-deep">{f3(m.internal.best_f1)}</span> → <span className="text-coral-deep">{f3(m.external.best_f1)}</span></>
                      : "—"}
                  </td>
                  <td className="py-3 text-right"><RelianceBar v={m.process_reliance_ratio} /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="mt-3 text-sm text-bone-dim">
          <Rich k="feat.real.corr" vars={{ r: real.rq4_correlation.toFixed(2) }} />
        </p>
      </div>

      <div className="mt-4 card card-pad border-2 border-sun/30 bg-sun-soft/40">
        <div className="eyebrow flex items-center gap-1.5 !text-sun"><Icon name="alertTriangle" size={14} /> {t("feat.real.caveat.title")}</div>
        <p className="mt-2 text-sm leading-relaxed text-bone-dim">{t("feat.real.caveat.body")}</p>
      </div>
    </section>
  );
}

type Mode = "physio" | "obs";
const MODE_MODEL: Record<Mode, "physio_only" | "obsproc_only"> = { physio: "physio_only", obs: "obsproc_only" };

function CheatSection() {
  const { t } = useLang();
  const [mode, setMode] = useState<Mode>("obs");
  const m = data.models[MODE_MODEL[mode]];
  const cheating = mode === "obs";
  const topFeatures = shap.models[MODE_MODEL[mode]].top_features.slice(0, 6);

  return (
    <section id="cheat" className="mb-16 scroll-mt-20">
      <SectionLabel>{t("feat.cheat.kicker")}</SectionLabel>
      <h2 className="font-display text-2xl font-bold text-bone md:text-3xl">
        {t("feat.cheat.title.a")} <span className="text-coral">{t("feat.cheat.title.cheat")}</span>
      </h2>
      <p className="mt-3 max-w-2xl text-bone-dim"><Rich k="feat.cheat.lede" /></p>

      <div className="mt-6 flex flex-col items-center gap-3">
        <p className="text-sm font-semibold text-mint-deep">{t("feat.cheat.hint")}</p>
        <Switch mode={mode} setMode={setMode}
          patient={t("feat.cheat.switch.patient")} patientSub={t("feat.cheat.switch.patient.sub")}
          chart={t("feat.cheat.switch.chart")} chartSub={t("feat.cheat.switch.chart.sub")} />
        <p className="text-xs font-medium text-bone-faint">{cheating ? t("feat.cheat.now.chart") : t("feat.cheat.now.patient")}</p>
      </div>

      <div className="mt-6 grid gap-4 md:grid-cols-2">
        <HospitalCard icon="house" tag={t("feat.cheat.home")} name="MIMIC-IV" sub={t("feat.cheat.home.sub")}
          auroc={m.internal.auroc} tone="veritas" collapsed={false} />
        <HospitalCard icon="building" tag={t("feat.cheat.unseen")} name="eICU" sub={t("feat.cheat.unseen.sub")}
          auroc={m.external.auroc} tone={cheating ? "deceit" : "veritas"} collapsed={cheating}
          collapsedLabel={t("feat.cheat.collapsed", { drop: m.auroc_drop_pct.toFixed(0) })} coinflip={t("feat.cheat.coinflip")} />
      </div>

      <div className={`card card-pad mt-4 border-2 ${cheating ? "border-coral/40" : "border-mint/40"}`}>
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="max-w-xl">
            <div className={`eyebrow ${cheating ? "!text-coral-deep" : ""}`}>{cheating ? t("feat.cheat.verdict.bad") : t("feat.cheat.verdict.good")}</div>
            <p className="mt-1.5 font-display text-lg font-semibold leading-snug text-bone">
              {cheating ? t("feat.cheat.verdict.bad.body") : t("feat.cheat.verdict.good.body")}
            </p>
          </div>
          <div className="shrink-0">
            <div className="mb-1 flex items-center md:justify-end"><span className="label">{t("feat.cheat.drop.label")}</span><Info text={t("g.drop")} /></div>
            <div className={`readout text-4xl font-bold ${cheating ? "text-coral-deep" : "text-mint-deep"}`}>
              <AnimatedNumber value={-m.auroc_drop_pct} decimals={1} suffix="%" />
            </div>
          </div>
        </div>
      </div>

      <div className="mt-5 grid gap-4 lg:grid-cols-[1fr_1.1fr]">
        <div className="card card-pad">
          <div className="flex items-center"><SectionLabel>{t("feat.cheat.reliance.title")}</SectionLabel><Info text={t("g.reliance")} /></div>
          <p className="mb-5 text-sm text-bone-dim">{t("feat.cheat.reliance.body")}</p>
          <RelianceMeter value={m.process_reliance_ratio} meter={t("feat.cheat.reliance.meter")} left={t("feat.cheat.reliance.left")} right={t("feat.cheat.reliance.right")} />
          <div className="hairline mt-5 grid grid-cols-2 gap-4 pt-4">
            <Stat k={t("feat.cheat.ece.label")} v={`+${(m.ece_increase * 100).toFixed(1)}pp`} tone={cheating ? "deceit" : "veritas"} />
            <Stat k={t("feat.cheat.best.label")} v={cheating ? t("feat.cheat.best.yes") : t("feat.cheat.best.no")} tone={cheating ? "deceit" : "veritas"} />
          </div>
        </div>

        <div className="card card-pad">
          <SectionLabel>{cheating ? t("feat.cheat.looks.cheat") : t("feat.cheat.looks.honest")}</SectionLabel>
          <p className="mb-4 text-sm text-bone-dim">{cheating ? t("feat.cheat.looks.body.cheat") : t("feat.cheat.looks.body.honest")}</p>
          <div className="space-y-2">
            {topFeatures.map((f: any, i: number) => (
              <div key={f.feature} className="flex items-center gap-3" style={{ animation: `rise 0.4s ${0.05 * i}s both` }}>
                <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${f.group === "observation" ? "bg-coral" : "bg-mint"}`} />
                <span className="flex-1 text-sm text-bone-dim">{featureLabel(f.feature)}</span>
                <span className={`text-[11px] font-semibold ${f.group === "observation" ? "text-coral-deep" : "text-mint-deep"}`}>
                  {f.group === "observation" ? t("feat.cheat.tag.process") : t("feat.cheat.tag.physiology")}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="card card-pad mt-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <SectionLabel>{t("feat.cheat.rq4.title")}</SectionLabel>
            <p className="mt-1 max-w-xl text-sm text-bone-dim">{t("feat.cheat.rq4.body")}</p>
          </div>
          <Tag tone="deceit">{t("feat.cheat.rq4.corr", { r: data.rq4_correlation.toFixed(2) })}</Tag>
        </div>
        <RelianceScatter
          points={data.rq4}
          xLabel={t("feat.chart.rq4.x")}
          yLabel={t("feat.chart.rq4.y")}
          names={{ physio: t("model.physio"), obs: t("model.obs"), combined: t("model.combined") }}
        />
      </div>
    </section>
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

/* ── shared small pieces ── */

function Meta({ icon, k, v }: { icon: IconName; k: string; v: string }) {
  return (
    <div>
      <div className="label flex items-center gap-1.5"><Icon name={icon} size={13} className="text-bone-faint" /> {k}</div>
      <div className="mt-0.5 text-sm font-medium text-bone">{v}</div>
    </div>
  );
}

function MetricCard({ label, internal, external, fmt, drop, lowerBetter, tip }: { label: string; internal: number; external: number; fmt: (x: number) => string; drop?: number; lowerBetter?: boolean; tip?: string }) {
  const worse = lowerBetter ? external > internal : external < internal;
  return (
    <div className="card card-pad">
      <div className="mb-3 flex items-center"><span className="label">{label}</span>{tip && <Info text={tip} />}</div>
      <div className="flex items-baseline gap-2">
        <span className="readout text-xl font-semibold text-mint-deep">{fmt(internal)}</span>
        <span className="text-bone-faint">→</span>
        <span className={`readout text-xl font-semibold ${worse ? "text-coral-deep" : "text-bone"}`}>{fmt(external)}</span>
      </div>
      {drop !== undefined && <div className="label mt-2">−{drop.toFixed(1)}%</div>}
    </div>
  );
}

function RelianceBar({ v }: { v: number }) {
  return (
    <div className="ml-auto flex w-28 items-center gap-2">
      <div className="h-2 flex-1 overflow-hidden rounded-pill bg-ink-600">
        <div className="h-full rounded-pill" style={{ width: `${v * 100}%`, background: v > 0.5 ? "#E8583A" : v > 0.1 ? "#DB9A1F" : "#0FA383" }} />
      </div>
      <span className="w-9 text-right text-bone-dim">{(v * 100).toFixed(0)}%</span>
    </div>
  );
}

function Switch({ mode, setMode, patient, patientSub, chart, chartSub }: { mode: Mode; setMode: (m: Mode) => void; patient: string; patientSub: string; chart: string; chartSub: string }) {
  const obs = mode === "obs";
  return (
    <div className="relative flex w-full max-w-md items-center rounded-pill border-2 border-ink-400 bg-white p-1.5">
      <div
        className={`absolute top-1.5 bottom-1.5 w-[calc(50%-6px)] rounded-pill transition-all duration-500 ${obs ? "translate-x-[calc(100%+0px)]" : "translate-x-0"}`}
        style={{ background: obs ? "#FDEEE8" : "#E3F6EF" }}
      />
      <button onClick={() => setMode("physio")} aria-pressed={!obs} className={`relative z-10 flex flex-1 flex-col items-center gap-0.5 rounded-pill px-4 py-3 text-center transition-colors ${!obs ? "text-mint-deep" : "text-bone-faint"}`}>
        <span className="flex items-center gap-1.5 font-display text-sm font-bold"><Icon name="sprout" size={16} /> {patient}</span>
        <span className="text-[10px] font-medium">{patientSub}</span>
      </button>
      <button onClick={() => setMode("obs")} aria-pressed={obs} className={`relative z-10 flex flex-1 flex-col items-center gap-0.5 rounded-pill px-4 py-3 text-center transition-colors ${obs ? "text-coral-deep" : "text-bone-faint"}`}>
        <span className="flex items-center gap-1.5 font-display text-sm font-bold"><Icon name="clipboard" size={16} /> {chart}</span>
        <span className="text-[10px] font-medium">{chartSub}</span>
      </button>
    </div>
  );
}

function HospitalCard({ icon, tag, name, sub, auroc, tone, collapsed, collapsedLabel, coinflip }: { icon: IconName; tag: string; name: string; sub: string; auroc: number; tone: "veritas" | "deceit"; collapsed: boolean; collapsedLabel?: string; coinflip?: string }) {
  const color = tone === "veritas" ? "#0FA383" : "#E8583A";
  return (
    <div className={`card card-pad relative overflow-hidden transition-all duration-500 ${collapsed ? "border-2 border-coral/40" : ""}`}>
      <div className="flex items-start justify-between">
        <div>
          <div className="label flex items-center gap-1.5"><Icon name={icon} size={13} className="text-bone-faint" /> {tag}</div>
          <h3 className="mt-1 font-display text-2xl font-bold text-bone">{name}</h3>
          <p className="text-xs text-bone-faint">{sub}</p>
        </div>
        {collapsed && <Tag tone="deceit">{collapsedLabel}</Tag>}
      </div>
      <div className="mt-5 flex items-end justify-between">
        <div>
          <div className="label mb-1">AUROC</div>
          <div className="readout text-5xl font-bold" style={{ color }}><AnimatedNumber value={auroc} decimals={3} /></div>
        </div>
        <div className="flex h-20 w-9 items-end overflow-hidden rounded-xl2 bg-ink-600">
          <div className="w-full rounded-xl2 transition-all duration-700" style={{ height: `${Math.max(4, ((auroc - 0.5) / 0.5) * 100)}%`, background: `linear-gradient(180deg, ${color}, ${color}44)` }} />
        </div>
      </div>
      {collapsed && (
        <div className="mt-4 flex items-center gap-2 rounded-xl2 bg-coral-soft px-3 py-2">
          <Icon name="alertTriangle" size={16} className="shrink-0 text-coral-deep" />
          <span className="text-xs text-bone-dim">{coinflip}</span>
        </div>
      )}
    </div>
  );
}

function RelianceMeter({ value, meter, left, right }: { value: number; meter: string; left: string; right: string }) {
  const tone = value > 0.5 ? "#E8583A" : value > 0.1 ? "#DB9A1F" : "#0FA383";
  return (
    <div>
      <div className="flex items-end justify-between">
        <span className="readout text-3xl font-bold" style={{ color: tone }}><AnimatedNumber value={value * 100} decimals={0} suffix="%" /></span>
        <span className="label">{meter}</span>
      </div>
      <div className="mt-3 h-3 overflow-hidden rounded-pill bg-ink-600">
        <div className="h-full rounded-pill transition-all duration-700" style={{ width: `${value * 100}%`, background: `linear-gradient(90deg, #0FA383, ${tone})` }} />
      </div>
      <div className="mt-1.5 flex justify-between text-[10px] font-medium text-bone-faint">
        <span>{left}</span>
        <span>{right}</span>
      </div>
    </div>
  );
}

function Stat({ k, v, tone }: { k: string; v: string; tone: "veritas" | "deceit" }) {
  return (
    <div>
      <div className="label mb-1">{k}</div>
      <div className={`text-sm font-semibold ${tone === "deceit" ? "text-coral-deep" : "text-mint-deep"}`}>{v}</div>
    </div>
  );
}
