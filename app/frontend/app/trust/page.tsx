"use client";

import { useState } from "react";
import cheatingData from "@/data/cheating_ai.json";
import type { CheatingAi, ModelName } from "@/lib/types";
import { RocCurve, ReliabilityCurve, CurveLegend } from "@/components/charts/curves";
import { SectionLabel, Tag } from "@/components/ui";
import { Info } from "@/components/Info";
import { useLang, Rich } from "@/lib/i18n";
import { pct, f3, f4 } from "@/lib/format";

const data = cheatingData as unknown as CheatingAi;
const ORDER: ModelName[] = ["physio_only", "obsproc_only", "combined"];
const MODEL_KEY: Record<ModelName, string> = {
  physio_only: "model.physio", obsproc_only: "model.obs", combined: "model.combined",
};

export default function TrustPage() {
  const { t } = useLang();
  const [model, setModel] = useState<ModelName>("obsproc_only");
  const m = data.models[model];

  return (
    <div className="mx-auto max-w-7xl px-6 py-10">
      <header className="mb-8 max-w-3xl">
        <SectionLabel>{t("trust.kicker")}</SectionLabel>
        <h1 className="font-display text-4xl tracking-tight text-bone md:text-5xl">{t("trust.title")}</h1>
        <p className="mt-4 text-bone-dim"><Rich k="trust.lede" /></p>
      </header>

      {/* prevalence banner */}
      <div className="panel mb-6 flex flex-wrap items-center gap-x-8 gap-y-3 px-6 py-4">
        <Meta k={t("trust.internal")} v={t("trust.prev", { ds: "MIMIC-IV", p: pct(data.meta.internal_prevalence, 1) })} tone="veritas" />
        <Meta k={t("trust.external")} v={t("trust.prev", { ds: "eICU", p: pct(data.meta.external_prevalence, 1) })} tone="deceit" />
        <Meta k={t("trust.horizon")} v={t("trust.horizon.v", { h: data.meta.prediction_horizon_h })} />
        <span className="ml-auto text-sm text-bone-faint">{t("trust.prevNote")}</span>
      </div>

      {/* model selector */}
      <div className="mb-6 flex flex-wrap gap-2">
        {ORDER.map((name) => (
          <button
            key={name}
            onClick={() => setModel(name)}
            className={`rounded-lg border px-4 py-2 font-mono text-xs uppercase tracking-[0.14em] transition-all ${
              model === name ? "border-veritas/60 bg-veritas/10 text-bone" : "border-ink-400/60 text-bone-dim hover:border-ink-400"
            }`}
          >
            {t(MODEL_KEY[name])}
          </button>
        ))}
      </div>

      {/* metric cards */}
      <p className="mb-3 text-sm text-bone-dim"><Rich k="trust.howread" /></p>
      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard label="AUROC" tip={t("g.auroc")} internal={m.internal.auroc} external={m.external.auroc} fmt={f3} drop={m.auroc_drop_pct} />
        <MetricCard label="AUPRC" tip={t("g.auprc")} internal={m.internal.auprc} external={m.external.auprc} fmt={f3} drop={m.auprc_drop_pct} />
        <MetricCard label="ECE" tip={t("g.ece")} internal={m.internal.ece} external={m.external.ece} fmt={f3} lowerBetter />
        <MetricCard label="Brier" tip={t("g.brier")} internal={m.internal.brier} external={m.external.brier} fmt={f4} lowerBetter />
      </div>

      {/* curves */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="panel panel-pad">
          <div className="mb-1 flex items-center justify-between">
            <SectionLabel>{t("trust.roc")}</SectionLabel>
            <Tag tone={m.auroc_drop_pct > 15 ? "deceit" : "veritas"}>−{m.auroc_drop_pct.toFixed(1)}% AUROC</Tag>
          </div>
          <RocCurve internal={m.roc.internal} external={m.roc.external} />
          <CurveLegend />
        </div>
        <div className="panel panel-pad">
          <div className="mb-1 flex items-center justify-between">
            <SectionLabel>{t("trust.calib")}</SectionLabel>
            <Tag tone={m.ece_increase > 0.01 ? "deceit" : "veritas"}>
              ECE {m.ece_increase >= 0 ? "+" : ""}{(m.ece_increase * 100).toFixed(1)}pp
            </Tag>
          </div>
          <ReliabilityCurve internal={m.reliability.internal} external={m.reliability.external} />
          <CurveLegend />
          <p className="mt-3 text-sm text-bone-dim">{t("trust.calib.body")}</p>
        </div>
      </div>

      {/* full comparison table */}
      <div className="panel panel-pad mt-6 overflow-x-auto">
        <SectionLabel>{t("trust.table")}</SectionLabel>
        <table className="w-full min-w-[640px] border-collapse text-sm">
          <thead>
            <tr className="label">
              <th className="py-2 text-left font-mono">{t("trust.col.model")}</th>
              <th className="py-2 text-right font-mono">{t("trust.col.auroc")}</th>
              <th className="py-2 text-right font-mono">{t("trust.col.drop")}</th>
              <th className="py-2 text-right font-mono">{t("trust.col.ece")}</th>
              <th className="py-2 text-right font-mono">{t("trust.col.reliance")}</th>
            </tr>
          </thead>
          <tbody className="font-mono">
            {ORDER.map((name) => {
              const x = data.models[name];
              const danger = x.auroc_drop_pct > 15;
              return (
                <tr key={name} className="border-t border-ink-400/40">
                  <td className="py-3 text-left"><span className="font-sans text-bone">{t(MODEL_KEY[name])}</span></td>
                  <td className="py-3 text-right text-bone-dim">
                    <span className="text-veritas">{f3(x.internal.auroc)}</span> → <span className="text-deceit">{f3(x.external.auroc)}</span>
                  </td>
                  <td className={`py-3 text-right ${danger ? "text-deceit" : "text-veritas"}`}>−{x.auroc_drop_pct.toFixed(1)}%</td>
                  <td className="py-3 text-right text-bone-dim">{f3(x.internal.ece)} → {f3(x.external.ece)}</td>
                  <td className="py-3 text-right"><RelianceBar v={x.process_reliance_ratio} /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Meta({ k, v, tone }: { k: string; v: string; tone?: "veritas" | "deceit" }) {
  return (
    <div>
      <div className={`label ${tone === "veritas" ? "label-veritas" : tone === "deceit" ? "label-deceit" : ""}`}>{k}</div>
      <div className="mt-0.5 text-sm text-bone">{v}</div>
    </div>
  );
}

function MetricCard({ label, internal, external, fmt, drop, lowerBetter, tip }: { label: string; internal: number; external: number; fmt: (x: number) => string; drop?: number; lowerBetter?: boolean; tip?: string }) {
  const worse = lowerBetter ? external > internal : external < internal;
  return (
    <div className="panel panel-pad">
      <div className="mb-3 flex items-center"><span className="label">{label}</span>{tip && <Info text={tip} />}</div>
      <div className="flex items-baseline gap-2">
        <span className="readout text-2xl text-veritas">{fmt(internal)}</span>
        <span className="text-bone-faint">→</span>
        <span className={`readout text-2xl ${worse ? "text-deceit" : "text-bone"}`}>{fmt(external)}</span>
      </div>
      <div className="label mt-2 flex justify-between">
        <span>MIMIC → eICU</span>
        {drop !== undefined && <span className={drop > 15 ? "text-deceit" : "text-bone-faint"}>−{drop.toFixed(1)}%</span>}
      </div>
    </div>
  );
}

function RelianceBar({ v }: { v: number }) {
  return (
    <div className="ml-auto flex w-32 items-center gap-2">
      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-ink-600">
        <div className="h-full rounded-full" style={{ width: `${v * 100}%`, background: v > 0.5 ? "#df5320" : v > 0.1 ? "#bb7d10" : "#0f9b82" }} />
      </div>
      <span className="w-9 text-right text-bone-dim">{(v * 100).toFixed(0)}%</span>
    </div>
  );
}
