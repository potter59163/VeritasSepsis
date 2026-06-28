"use client";

import { useState } from "react";
import cheatingData from "@/data/cheating_ai.json";
import shapData from "@/data/shap_global.json";
import type { CheatingAi } from "@/lib/types";
import { AnimatedNumber, SectionLabel, Tag } from "@/components/ui";
import { RelianceScatter } from "@/components/charts/scatter";
import { Info } from "@/components/Info";
import { featureLabel } from "@/lib/format";
import { useLang, Rich } from "@/lib/i18n";

const data = cheatingData as unknown as CheatingAi;
const shap = shapData as any;

type Mode = "physio" | "obs";
const MODEL: Record<Mode, "physio_only" | "obsproc_only"> = { physio: "physio_only", obs: "obsproc_only" };

export default function CheatingAiPage() {
  const { t } = useLang();
  const [mode, setMode] = useState<Mode>("obs");
  const m = data.models[MODEL[mode]];
  const cheating = mode === "obs";
  const topFeatures = shap.models[MODEL[mode]].top_features.slice(0, 6);

  return (
    <div className="mx-auto max-w-7xl px-6 py-10">
      <header className="mb-10 max-w-3xl">
        <SectionLabel>{t("cheat.kicker")}</SectionLabel>
        <h1 className="font-display text-4xl tracking-tight text-bone md:text-6xl">
          {t("cheat.title.a")} <span className="italic text-deceit">{t("cheat.title.cheat")}</span>.
        </h1>
        <p className="mt-5 text-lg text-bone-dim"><Rich k="cheat.lede" /></p>
      </header>

      {/* ── THE SWITCH ── */}
      <div className="flex flex-col items-center gap-3 py-2">
        <p className="font-mono text-[10.5px] uppercase tracking-[0.18em] text-veritas/80">{t("cheat.hint")}</p>
        <Switch mode={mode} setMode={setMode}
          patient={t("cheat.switch.patient")} patientSub={t("cheat.switch.patient.sub")}
          chart={t("cheat.switch.chart")} chartSub={t("cheat.switch.chart.sub")} />
        <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-bone-faint">
          {cheating ? t("cheat.now.chart") : t("cheat.now.patient")}
        </p>
      </div>

      {/* ── THE STAGE ── */}
      <div className="mt-8 grid gap-5 md:grid-cols-2">
        <HospitalCard tag={t("cheat.home")} name="MIMIC-IV" sub={t("cheat.home.sub")}
          auroc={m.internal.auroc} tone="veritas" collapsed={false} />
        <HospitalCard tag={t("cheat.unseen")} name="eICU" sub={t("cheat.unseen.sub")}
          auroc={m.external.auroc} tone={cheating ? "deceit" : "veritas"} collapsed={cheating}
          collapsedLabel={t("cheat.collapsed", { drop: m.auroc_drop_pct.toFixed(0) })} coinflip={t("cheat.coinflip")} />
      </div>

      {/* ── VERDICT ── */}
      <div className={`panel panel-pad mt-5 overflow-hidden transition-colors duration-500 ${cheating ? "border-deceit/40" : "border-veritas/40"}`}>
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="max-w-2xl">
            <div className={cheating ? "label-deceit" : "label-veritas"}>{cheating ? t("cheat.verdict.bad") : t("cheat.verdict.good")}</div>
            <p className="mt-2 font-display text-2xl leading-snug text-bone">
              {cheating ? t("cheat.verdict.bad.body") : t("cheat.verdict.good.body")}
            </p>
          </div>
          <div className="shrink-0">
            <div className="mb-1 flex items-center md:justify-end"><span className="label">{t("cheat.drop.label")}</span><Info text={t("g.drop")} /></div>
            <div className={`readout text-5xl font-semibold ${cheating ? "text-deceit" : "text-veritas"}`}>
              <AnimatedNumber value={-m.auroc_drop_pct} decimals={1} suffix="%" />
            </div>
          </div>
        </div>
      </div>

      {/* ── THE TELL ── */}
      <div className="mt-5 grid gap-5 lg:grid-cols-[1fr_1.1fr]">
        <div className="panel panel-pad">
          <div className="flex items-center"><SectionLabel>{t("cheat.reliance.title")}</SectionLabel><Info text={t("g.reliance")} /></div>
          <p className="mb-5 text-sm text-bone-dim">{t("cheat.reliance.body")}</p>
          <RelianceMeter value={m.process_reliance_ratio} meter={t("cheat.reliance.meter")} left={t("cheat.reliance.left")} right={t("cheat.reliance.right")} />
          <div className="hairline mt-5 grid grid-cols-2 gap-4 pt-4">
            <Stat k={t("cheat.ece.label")} v={`${m.ece_increase >= 0 ? "+" : ""}${(m.ece_increase * 100).toFixed(1)}pp`} tone={cheating ? "deceit" : "veritas"} />
            <Stat k={t("cheat.best.label")} v={cheating ? t("cheat.best.yes") : t("cheat.best.no")} tone={cheating ? "deceit" : "veritas"} />
          </div>
        </div>

        <div className="panel panel-pad">
          <SectionLabel>{cheating ? t("cheat.looks.cheat") : t("cheat.looks.honest")}</SectionLabel>
          <p className="mb-4 text-sm text-bone-dim">{cheating ? t("cheat.looks.body.cheat") : t("cheat.looks.body.honest")}</p>
          <div className="space-y-2">
            {topFeatures.map((f: any, i: number) => (
              <div key={f.feature} className="flex items-center gap-3" style={{ animation: `rise 0.4s ${0.05 * i}s both` }}>
                <span className={`h-2 w-2 shrink-0 rounded-full ${f.group === "observation" ? "bg-deceit" : "bg-veritas"}`} />
                <span className="flex-1 text-sm text-bone-dim">{featureLabel(f.feature)}</span>
                <span className={`font-mono text-[9px] uppercase tracking-[0.14em] ${f.group === "observation" ? "text-deceit" : "text-veritas"}`}>
                  {f.group === "observation" ? t("cheat.tag.process") : t("cheat.tag.physiology")}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ── WHY: RQ4 ── */}
      <div className="panel panel-pad mt-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <SectionLabel>{t("cheat.rq4.title")}</SectionLabel>
            <p className="mt-1 max-w-2xl text-sm text-bone-dim">{t("cheat.rq4.body")}</p>
          </div>
          <Tag tone="deceit">{t("cheat.rq4.corr", { r: data.rq4_correlation.toFixed(2) })}</Tag>
        </div>
        <RelianceScatter points={data.rq4} />
      </div>

      <p className="mt-6 text-center font-mono text-[10px] uppercase tracking-[0.18em] text-bone-faint">{t("cheat.foot")}</p>
    </div>
  );
}

function Switch({ mode, setMode, patient, patientSub, chart, chartSub }: { mode: Mode; setMode: (m: Mode) => void; patient: string; patientSub: string; chart: string; chartSub: string }) {
  const obs = mode === "obs";
  return (
    <div className="relative flex w-full max-w-xl items-center rounded-2xl border border-ink-400/70 bg-ink-800/80 p-1.5">
      <div
        className={`absolute top-1.5 bottom-1.5 w-[calc(50%-6px)] rounded-xl transition-all duration-500 ${obs ? "translate-x-[calc(100%+0px)]" : "translate-x-0"}`}
        style={{ background: obs ? "linear-gradient(135deg,#df532033,#df532011)" : "linear-gradient(135deg,#0f9b8233,#0f9b8211)", boxShadow: `inset 0 0 0 1px ${obs ? "#df532066" : "#0f9b8266"}` }}
      />
      <button onClick={() => setMode("physio")} className={`relative z-10 flex-1 rounded-xl px-4 py-3.5 text-center transition-colors ${!obs ? "text-veritas" : "text-bone-faint"}`}>
        <div className="font-display text-base font-semibold">{patient}</div>
        <div className="font-mono text-[9.5px] uppercase tracking-[0.16em] opacity-80">{patientSub}</div>
      </button>
      <button onClick={() => setMode("obs")} className={`relative z-10 flex-1 rounded-xl px-4 py-3.5 text-center transition-colors ${obs ? "text-deceit" : "text-bone-faint"}`}>
        <div className="font-display text-base font-semibold">{chart}</div>
        <div className="font-mono text-[9.5px] uppercase tracking-[0.16em] opacity-80">{chartSub}</div>
      </button>
    </div>
  );
}

function HospitalCard({ tag, name, sub, auroc, tone, collapsed, collapsedLabel, coinflip }: { tag: string; name: string; sub: string; auroc: number; tone: "veritas" | "deceit"; collapsed: boolean; collapsedLabel?: string; coinflip?: string }) {
  const color = tone === "veritas" ? "#0f9b82" : "#df5320";
  return (
    <div className={`panel panel-pad relative overflow-hidden transition-all duration-500 ${collapsed ? "border-deceit/50" : "border-ink-400/70"}`}>
      <div className="flex items-start justify-between">
        <div>
          <div className={`label ${tone === "veritas" ? "label-veritas" : "label-deceit"}`}>{tag}</div>
          <h3 className="mt-1 font-display text-3xl text-bone">{name}</h3>
          <p className="text-xs text-bone-faint">{sub}</p>
        </div>
        {collapsed && <Tag tone="deceit">{collapsedLabel}</Tag>}
      </div>

      <div className="mt-6 flex items-end justify-between">
        <div>
          <div className="label mb-1">AUROC</div>
          <div className="readout text-6xl font-semibold" style={{ color }}>
            <AnimatedNumber value={auroc} decimals={3} />
          </div>
        </div>
        <div className="flex h-24 w-10 items-end overflow-hidden rounded bg-ink-700/60">
          <div className="w-full rounded-t transition-all duration-700" style={{ height: `${Math.max(4, ((auroc - 0.5) / 0.5) * 100)}%`, background: `linear-gradient(180deg, ${color}, ${color}44)` }} />
        </div>
      </div>

      {collapsed && (
        <div className="mt-4 flex items-center gap-2 rounded-lg border border-deceit/30 bg-deceit/5 px-3 py-2">
          <span className="grid h-5 w-5 place-items-center rounded-full bg-deceit/20 text-deceit">!</span>
          <span className="text-xs text-bone-dim">{coinflip}</span>
        </div>
      )}
    </div>
  );
}

function RelianceMeter({ value, meter, left, right }: { value: number; meter: string; left: string; right: string }) {
  const tone = value > 0.5 ? "#df5320" : value > 0.1 ? "#bb7d10" : "#0f9b82";
  return (
    <div>
      <div className="flex items-end justify-between">
        <span className="readout text-4xl font-semibold" style={{ color: tone }}>
          <AnimatedNumber value={value * 100} decimals={0} suffix="%" />
        </span>
        <span className="label">{meter}</span>
      </div>
      <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-ink-700">
        <div className="h-full rounded-full transition-all duration-700" style={{ width: `${value * 100}%`, background: `linear-gradient(90deg, #0f9b82, ${tone})` }} />
      </div>
      <div className="mt-1.5 flex justify-between font-mono text-[9px] uppercase tracking-[0.14em] text-bone-faint">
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
      <div className={`text-sm ${tone === "deceit" ? "text-deceit" : "text-veritas"}`}>{v}</div>
    </div>
  );
}
