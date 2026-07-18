"use client";

import { useState } from "react";
import Link from "next/link";
import realValidationData from "@/data/real_validation.json";
import type { ModelName, RealValidation } from "@/lib/types";
import { RocCurve, ReliabilityCurve, CurveLegend } from "@/components/charts/curves";
import { RelianceScatter } from "@/components/charts/scatter";
import { SectionLabel, Tag, AnimatedNumber } from "@/components/ui";
import { Info } from "@/components/Info";
import { Icon, type IconName } from "@/components/Icon";
import { useLang, Rich } from "@/lib/i18n";
import { f3 } from "@/lib/format";

const real = realValidationData as unknown as RealValidation;
const ORDER: ModelName[] = ["physio_only", "obsproc_only", "combined"];
const MODEL_KEY: Record<ModelName, string> = {
  physio_only: "model.physio", obsproc_only: "model.obs", combined: "model.combined",
};

type Mode = "physio" | "obs";
const MODE_MODEL: Record<Mode, ModelName> = { physio: "physio_only", obs: "obsproc_only" };

/** Every figure here is REAL cross-hospital validation (real_validation.json),
 *  deliberately not the synthetic teaching set — so this page and the written
 *  submission report exactly the same numbers. */
export default function CheatingPage() {
  const { t } = useLang();
  const [mode, setMode] = useState<Mode>("obs");
  const m = real.models[MODE_MODEL[mode]];
  const cheating = mode === "obs";

  const auprcDrop = ((m.internal.auprc - m.external.auprc) / m.internal.auprc) * 100;
  const eceIncrease = m.external.ece - m.internal.ece;

  const rq4 = ORDER.map((name) => ({
    model: name,
    process_reliance_ratio: real.models[name].process_reliance_ratio,
    auroc_drop_pct: real.models[name].auroc_drop_pct,
  }));

  return (
    <div className="mx-auto max-w-6xl px-5 py-10">
      {/* ── Hero ── */}
      <header className="stagger mb-10 max-w-3xl">
        <div className="chip mb-4 w-fit !py-1 !text-xs">
          <Icon name="film" size={14} className="text-coral" /> {t("ch.eyebrow")}
        </div>
        <h1 className="font-display text-[30px] font-bold leading-[1.15] text-bone md:text-[46px]">
          {t("ch.title")}
        </h1>
        <p className="mt-4 text-base leading-relaxed text-bone-dim md:text-lg"><Rich k="ch.lede" /></p>
      </header>

      {/* ── The experiment ── */}
      <section className="mb-12">
        <SectionLabel>{t("ch.setup.kicker")}</SectionLabel>
        <div className="grid gap-4 md:grid-cols-2">
          <SetupCard icon="sprout" tone="mint" title={t("ch.setup.a.t")} body={t("ch.setup.a.b")} />
          <SetupCard icon="clipboard" tone="coral" title={t("ch.setup.b.t")} body={t("ch.setup.b.b")} />
        </div>
        <p className="mt-3 text-sm text-bone-faint">
          {t("ch.setup.note", {
            n1: real.meta.n_internal_stays.toLocaleString(),
            n2: real.meta.n_external_stays.toLocaleString(),
          })}
        </p>
      </section>

      {/* ── The switch ── */}
      <section className="mb-8 flex flex-col items-center gap-3">
        <p className="text-sm font-semibold text-mint-deep">{t("ch.switch.hint")}</p>
        <Switch
          mode={mode} setMode={setMode}
          patient={t("ch.switch.patient")} patientSub={t("ch.switch.patient.sub")}
          chart={t("ch.switch.chart")} chartSub={t("ch.switch.chart.sub")}
        />
        <p className={`text-xs font-semibold ${cheating ? "text-coral-deep" : "text-mint-deep"}`}>
          {cheating ? t("ch.now.chart") : t("ch.now.patient")}
        </p>
      </section>

      {/* ── Two hospitals ── */}
      <section className="mb-4 grid gap-4 md:grid-cols-2">
        <HospitalCard
          icon="house" tag={t("ch.home")} name="MIMIC-IV" sub={t("ch.home.sub")}
          auroc={m.internal.auroc} tone="veritas" collapsed={false}
        />
        <HospitalCard
          icon="building" tag={t("ch.unseen")} name="eICU-CRD" sub={t("ch.unseen.sub")}
          auroc={m.external.auroc} tone={cheating ? "deceit" : "veritas"} collapsed={cheating}
          collapsedLabel={`−${m.auroc_drop_pct.toFixed(1)}%`}
        />
      </section>

      {/* ── Verdict ── */}
      <section className={`card card-pad mb-10 border-2 ${cheating ? "border-coral/40 bg-coral-soft/30" : "border-mint/40 bg-mint-soft/30"}`}>
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="max-w-2xl">
            <div className={`eyebrow flex items-center gap-1.5 ${cheating ? "!text-coral-deep" : "!text-mint-deep"}`}>
              <Icon name={cheating ? "alertTriangle" : "shieldCheck"} size={14} />
              {cheating ? t("ch.verdict.cheat") : t("ch.verdict.honest")}
            </div>
            <p className="mt-2 font-display text-lg font-semibold leading-snug text-bone">
              {cheating
                ? t("ch.verdict.cheat.body", { a: f3(m.internal.auroc) })
                : t("ch.verdict.honest.body", { a: f3(m.internal.auroc) })}
            </p>
          </div>
          <div className="shrink-0">
            <div className="mb-1 flex items-center md:justify-end">
              <span className="label">{t("ch.drop.label")}</span><Info text={t("g.drop")} />
            </div>
            <div className={`readout text-5xl font-bold ${cheating ? "text-coral-deep" : "text-mint-deep"}`}>
              <AnimatedNumber value={-m.auroc_drop_pct} decimals={1} suffix="%" />
            </div>
          </div>
        </div>
      </section>

      {/* ── Curves (both follow the switch) ── */}
      <section className="mb-10 grid gap-5 lg:grid-cols-2">
        <div className="card card-pad">
          <div className="mb-1 flex items-center justify-between">
            <SectionLabel>{t("ch.roc")}</SectionLabel>
            <Tag tone={cheating ? "deceit" : "veritas"}>−{m.auroc_drop_pct.toFixed(1)}%</Tag>
          </div>
          <RocCurve internal={m.roc.internal} external={m.roc.external}
            xLabel={t("feat.chart.roc.x")} yLabel={t("feat.chart.roc.y")} />
          <CurveLegend home={t("feat.legend.home")} newHospital={t("feat.legend.new")} perfect={t("feat.legend.perfect")} />
        </div>
        <div className="card card-pad">
          <div className="mb-1 flex items-center justify-between">
            <SectionLabel>{t("ch.calib")}</SectionLabel>
            <Tag tone={eceIncrease > 0 ? "deceit" : "veritas"}>
              {eceIncrease >= 0 ? "+" : ""}{(eceIncrease * 100).toFixed(1)}pp
            </Tag>
          </div>
          <ReliabilityCurve internal={m.reliability.internal} external={m.reliability.external}
            xLabel={t("feat.chart.calib.x")} yLabel={t("feat.chart.calib.y")} />
          <CurveLegend home={t("feat.legend.home")} newHospital={t("feat.legend.new")} perfect={t("feat.legend.perfect")} />
        </div>
      </section>

      {/* ── Reliance meter + supporting metrics ── */}
      <section className="mb-12 grid gap-5 lg:grid-cols-[1fr_1fr]">
        <div className="card card-pad">
          <div className="flex items-center"><SectionLabel>{t("ch.reliance.title")}</SectionLabel><Info text={t("g.reliance")} /></div>
          <p className="mb-5 text-sm text-bone-dim">{t("ch.reliance.body")}</p>
          <RelianceMeter value={m.process_reliance_ratio} meter={t("ch.reliance.meter")}
            left={t("ch.reliance.left")} right={t("ch.reliance.right")} />
        </div>
        <div className="card card-pad">
          <SectionLabel>{t("ch.table.kicker")}</SectionLabel>
          <div className="mt-4 space-y-4">
            <MetricRow label={t("ch.stat.auprc")} internal={m.internal.auprc} external={m.external.auprc}
              note={`−${auprcDrop.toFixed(1)}%`} bad={cheating} />
            {m.internal.best_f1 != null && m.external.best_f1 != null && (
              <MetricRow label={t("ch.stat.f1")} internal={m.internal.best_f1} external={m.external.best_f1} bad={cheating} />
            )}
            <MetricRow label={t("ch.stat.ece")} internal={m.internal.ece} external={m.external.ece}
              note={`${eceIncrease >= 0 ? "+" : ""}${(eceIncrease * 100).toFixed(1)}pp`} lowerBetter />
          </div>
        </div>
      </section>

      {/* ── The proof across all three models ── */}
      <section className="mb-12">
        <SectionLabel>{t("ch.proof.kicker")}</SectionLabel>
        <h2 className="font-display text-2xl font-bold text-bone md:text-3xl">{t("ch.proof.title")}</h2>
        <p className="mt-3 max-w-2xl text-bone-dim">{t("ch.proof.body")}</p>
        <div className="card card-pad mt-5">
          <div className="mb-3 flex justify-end">
            <Tag tone="sun">{t("ch.proof.corr", { r: real.rq4_correlation.toFixed(2) })}</Tag>
          </div>
          <RelianceScatter
            points={rq4}
            xLabel={t("feat.chart.rq4.x")}
            yLabel={t("feat.chart.rq4.y")}
            names={{ physio: t("model.physio"), obs: t("model.obs"), combined: t("model.combined") }}
          />
          <p className="mt-4 rounded-xl2 bg-sun-soft/50 px-4 py-3 text-sm leading-relaxed text-bone-dim">
            {t("ch.proof.caveat")}
          </p>
        </div>
      </section>

      {/* ── Full table ── */}
      <section className="mb-12">
        <SectionLabel>{t("ch.table.kicker")}</SectionLabel>
        <h2 className="font-display text-2xl font-bold text-bone md:text-3xl">{t("ch.table.title")}</h2>
        <div className="card card-pad mt-5 overflow-x-auto">
          <table className="w-full min-w-[620px] border-collapse text-sm">
            <thead>
              <tr className="label">
                <th className="py-2 text-left">{t("ch.col.model")}</th>
                <th className="py-2 text-right">{t("ch.col.auroc")}</th>
                <th className="py-2 text-right">{t("ch.col.drop")}</th>
                <th className="py-2 text-right">{t("ch.col.ece")}</th>
                <th className="py-2 text-right">{t("ch.col.reliance")}</th>
              </tr>
            </thead>
            <tbody>
              {ORDER.map((name) => {
                const x = real.models[name];
                const danger = x.auroc_drop_pct > 10;
                return (
                  <tr key={name} className="border-t border-ink-400/50">
                    <td className="py-3 text-left font-medium text-bone">{t(MODEL_KEY[name])}</td>
                    <td className="readout py-3 text-right text-bone-dim">
                      <span className="text-mint-deep">{f3(x.internal.auroc)}</span>
                      {" → "}
                      <span className={danger ? "text-coral-deep" : "text-bone"}>{f3(x.external.auroc)}</span>
                    </td>
                    <td className={`readout py-3 text-right font-semibold ${danger ? "text-coral-deep" : "text-mint-deep"}`}>
                      −{x.auroc_drop_pct.toFixed(1)}%
                    </td>
                    <td className="readout py-3 text-right text-bone-dim">
                      {f3(x.internal.ece)} → {f3(x.external.ece)}
                    </td>
                    <td className="py-3 text-right"><RelianceBar v={x.process_reliance_ratio} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* ── Why it matters + provenance ── */}
      <section className="mb-6">
        <SectionLabel>{t("ch.why.kicker")}</SectionLabel>
        <h2 className="font-display text-2xl font-bold text-bone md:text-3xl">{t("ch.why.title")}</h2>
        <p className="mt-3 max-w-3xl leading-relaxed text-bone-dim">{t("ch.why.body")}</p>
      </section>

      <section className="card card-pad border-2 border-mint/30 bg-mint-soft/30">
        <div className="eyebrow flex items-center gap-1.5 !text-mint-deep">
          <Icon name="shieldCheck" size={14} /> {t("ch.data.title")}
        </div>
        <p className="mt-2 text-sm leading-relaxed text-bone-dim">{t("ch.data.body")}</p>
        <Link href="/" className="btn btn-primary btn-sm mt-4 w-fit">{t("ch.cta")}</Link>
      </section>
    </div>
  );
}

/* ── pieces ── */

function SetupCard({ icon, tone, title, body }: { icon: IconName; tone: "mint" | "coral"; title: string; body: string }) {
  const mint = tone === "mint";
  return (
    <div className={`card card-pad border-2 ${mint ? "border-mint/40" : "border-coral/40"}`}>
      <div className={`grid h-11 w-11 place-items-center rounded-full ${mint ? "bg-mint-soft" : "bg-coral-soft"}`}>
        <Icon name={icon} size={20} className={mint ? "text-mint-deep" : "text-coral-deep"} />
      </div>
      <h3 className="mt-3 font-display text-lg font-bold text-bone">{title}</h3>
      <p className="mt-1.5 text-sm leading-relaxed text-bone-dim">{body}</p>
    </div>
  );
}

function Switch({ mode, setMode, patient, patientSub, chart, chartSub }: {
  mode: Mode; setMode: (m: Mode) => void;
  patient: string; patientSub: string; chart: string; chartSub: string;
}) {
  const obs = mode === "obs";
  return (
    <div className="relative flex w-full max-w-md items-center rounded-pill border-2 border-ink-400 bg-white p-1.5">
      <div
        className={`absolute bottom-1.5 top-1.5 w-[calc(50%-6px)] rounded-pill transition-all duration-500 ${obs ? "translate-x-[calc(100%+0px)]" : "translate-x-0"}`}
        style={{ background: obs ? "#FDEEE8" : "#E3F6EF" }}
      />
      <button onClick={() => setMode("physio")} aria-pressed={!obs}
        className={`relative z-10 flex flex-1 flex-col items-center gap-0.5 rounded-pill px-4 py-3 text-center transition-colors ${!obs ? "text-mint-deep" : "text-bone-faint"}`}>
        <span className="flex items-center gap-1.5 font-display text-sm font-bold"><Icon name="sprout" size={16} /> {patient}</span>
        <span className="text-[10px] font-medium">{patientSub}</span>
      </button>
      <button onClick={() => setMode("obs")} aria-pressed={obs}
        className={`relative z-10 flex flex-1 flex-col items-center gap-0.5 rounded-pill px-4 py-3 text-center transition-colors ${obs ? "text-coral-deep" : "text-bone-faint"}`}>
        <span className="flex items-center gap-1.5 font-display text-sm font-bold"><Icon name="clipboard" size={16} /> {chart}</span>
        <span className="text-[10px] font-medium">{chartSub}</span>
      </button>
    </div>
  );
}

function HospitalCard({ icon, tag, name, sub, auroc, tone, collapsed, collapsedLabel }: {
  icon: IconName; tag: string; name: string; sub: string; auroc: number;
  tone: "veritas" | "deceit"; collapsed: boolean; collapsedLabel?: string;
}) {
  const color = tone === "veritas" ? "#0FA383" : "#E8583A";
  return (
    <div className={`card card-pad relative overflow-hidden transition-all duration-500 ${collapsed ? "border-2 border-coral/40" : ""}`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="label flex items-center gap-1.5"><Icon name={icon} size={13} className="text-bone-faint" /> {tag}</div>
          <h3 className="mt-1 font-display text-2xl font-bold text-bone">{name}</h3>
          <p className="text-xs text-bone-faint">{sub}</p>
        </div>
        {collapsed && collapsedLabel && <Tag tone="deceit">{collapsedLabel}</Tag>}
      </div>
      <div className="mt-5 flex items-end justify-between">
        <div>
          <div className="label mb-1">AUROC</div>
          <div className="readout text-5xl font-bold" style={{ color }}>
            <AnimatedNumber value={auroc} decimals={3} />
          </div>
        </div>
        <div className="flex h-20 w-9 items-end overflow-hidden rounded-xl2 bg-ink-600">
          <div className="w-full rounded-xl2 transition-all duration-700"
            style={{ height: `${Math.max(4, ((auroc - 0.5) / 0.5) * 100)}%`, background: `linear-gradient(180deg, ${color}, ${color}44)` }} />
        </div>
      </div>
    </div>
  );
}

function RelianceMeter({ value, meter, left, right }: { value: number; meter: string; left: string; right: string }) {
  const tone = value > 0.5 ? "#E8583A" : value > 0.1 ? "#DB9A1F" : "#0FA383";
  return (
    <div>
      <div className="flex items-end justify-between">
        <span className="readout text-4xl font-bold" style={{ color: tone }}>
          <AnimatedNumber value={value * 100} decimals={0} suffix="%" />
        </span>
        <span className="label">{meter}</span>
      </div>
      <div className="mt-3 h-3 overflow-hidden rounded-pill bg-ink-600">
        <div className="h-full rounded-pill transition-all duration-700"
          style={{ width: `${value * 100}%`, background: `linear-gradient(90deg, #0FA383, ${tone})` }} />
      </div>
      <div className="mt-1.5 flex justify-between text-[10px] font-medium text-bone-faint">
        <span>{left}</span><span>{right}</span>
      </div>
    </div>
  );
}

function MetricRow({ label, internal, external, note, bad, lowerBetter }: {
  label: string; internal: number; external: number; note?: string; bad?: boolean; lowerBetter?: boolean;
}) {
  const worse = lowerBetter ? external > internal : external < internal;
  return (
    <div className="hairline flex items-baseline justify-between pt-3 first:border-0 first:pt-0">
      <span className="label">{label}</span>
      <span className="readout text-sm font-semibold">
        <span className="text-mint-deep">{f3(internal)}</span>
        <span className="text-bone-faint"> → </span>
        <span className={worse ? "text-coral-deep" : "text-bone"}>{f3(external)}</span>
        {note && <span className={`ml-2 text-xs ${bad || worse ? "text-coral-deep" : "text-bone-faint"}`}>{note}</span>}
      </span>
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
