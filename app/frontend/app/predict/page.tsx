"use client";

import { useState } from "react";
import demoPredictions from "@/data/demo_predictions.json";
import type { DemoCase, PredictResponse } from "@/lib/types";
import { predict } from "@/lib/api";
import { RiskGauge } from "@/components/charts/gauge";
import { ShapWaterfall } from "@/components/charts/bars";
import { SectionLabel, Tag } from "@/components/ui";
import { useBackend } from "@/components/backend";
import { Info } from "@/components/Info";
import { useLang, Rich } from "@/lib/i18n";

type Field = { key: string; unit: string; min: number; max: number; step: number };
const VITALS: Field[] = [
  { key: "heart_rate", unit: "bpm", min: 20, max: 250, step: 1 },
  { key: "resp_rate", unit: "/min", min: 2, max: 80, step: 1 },
  { key: "temperature", unit: "°C", min: 30, max: 44, step: 0.1 },
  { key: "sbp", unit: "mmHg", min: 40, max: 260, step: 1 },
  { key: "dbp", unit: "mmHg", min: 10, max: 160, step: 1 },
  { key: "map", unit: "mmHg", min: 20, max: 200, step: 1 },
  { key: "spo2", unit: "%", min: 40, max: 100, step: 1 },
  { key: "gcs", unit: "", min: 3, max: 15, step: 1 },
  { key: "fio2", unit: "", min: 0.21, max: 1, step: 0.01 },
];
const LABS: Field[] = [
  { key: "wbc", unit: "10⁹/L", min: 0, max: 120, step: 0.1 },
  { key: "lactate", unit: "mmol/L", min: 0, max: 30, step: 0.1 },
  { key: "creatinine", unit: "mg/dL", min: 0, max: 20, step: 0.1 },
  { key: "platelet", unit: "10⁹/L", min: 0, max: 1200, step: 1 },
  { key: "bilirubin", unit: "mg/dL", min: 0, max: 60, step: 0.1 },
];

const cases = demoPredictions as unknown as (DemoCase & { result: PredictResponse })[];

function band(p: number, t: (k: string) => string) {
  if (p >= 0.5) return { label: t("predict.band.high"), tone: "alarm" as const };
  if (p >= 0.2) return { label: t("predict.band.watch"), tone: "watch" as const };
  return { label: t("predict.band.low"), tone: "ok" as const };
}

export default function PredictPage() {
  const { t } = useLang();
  const { status } = useBackend();
  const [vitals, setVitals] = useState<Record<string, number | "">>(() => ({ ...cases[0].vitals }));
  const [activeCase, setActiveCase] = useState<string>(cases[0].id);
  const [result, setResult] = useState<PredictResponse | null>(cases[0].result);
  const [loading, setLoading] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  function loadCase(c: DemoCase & { result: PredictResponse }) {
    setVitals({ ...c.vitals }); setActiveCase(c.id); setResult(c.result); setNote(null);
  }
  function setField(k: string, raw: string) {
    setActiveCase(""); setVitals((v) => ({ ...v, [k]: raw === "" ? "" : Number(raw) }));
  }
  async function run() {
    setLoading(true); setNote(null);
    const payload: Record<string, number | null> = {};
    for (const k of Object.keys(vitals)) payload[k] = vitals[k] === "" ? null : (vitals[k] as number);
    try {
      setResult(await predict(payload, "physio_only"));
    } catch {
      const bundled = cases.find((c) => c.id === activeCase);
      if (bundled) { setResult(bundled.result); setNote(t("predict.offline.bundled")); }
      else setNote(t("predict.offline.custom"));
    } finally { setLoading(false); }
  }

  const hasResult = !!result && !Number.isNaN(result.risk_probability);
  const b = hasResult ? band(result!.risk_probability, t) : null;

  return (
    <div className="mx-auto max-w-7xl px-6 py-10">
      <header className="mb-7 max-w-3xl">
        <SectionLabel>{t("predict.kicker")}</SectionLabel>
        <h1 className="font-display text-4xl tracking-tight text-bone md:text-5xl">{t("predict.title")}</h1>
        <p className="mt-4 text-bone-dim">{t("predict.lede")}</p>
      </header>

      <div className="mb-6">
        <div className="mb-2 flex items-center justify-between">
          <span className="label">{t("predict.step1")}</span>
          <StatusPill status={status} label={t(`predict.status.${status}`)} />
        </div>
        <div className="flex flex-wrap gap-2">
          {cases.map((c) => (
            <button key={c.id} onClick={() => loadCase(c)}
              className={`rounded-lg border px-3.5 py-2 text-left text-sm transition-all ${
                activeCase === c.id ? "border-veritas/60 bg-veritas/10 text-bone" : "border-ink-400/60 text-bone-dim hover:border-ink-400 hover:text-bone"
              }`}>
              <span className="font-medium">{t(`case.${c.id}.name`)}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.05fr_1fr]">
        {/* inputs */}
        <div className="panel panel-pad">
          <div className="label mb-3">{t("predict.step2")}</div>
          {activeCase && (
            <p className="mb-5 rounded-lg border border-ink-400/50 bg-ink-700/40 p-3 text-sm text-bone-dim">{t(`case.${activeCase}.desc`)}</p>
          )}
          <FieldGroup title={t("predict.vitals")} fields={VITALS} vitals={vitals} setField={setField} t={t} />
          <div className="hairline my-6" />
          <FieldGroup title={t("predict.labs")} fields={LABS} vitals={vitals} setField={setField} t={t} />
          <button onClick={run} disabled={loading} className="btn btn-primary mt-7 w-full disabled:opacity-60">
            {loading ? <><span className="spinner h-3.5 w-3.5" /> {t("predict.scoring")}</> : t("predict.button")}
          </button>
          {note && <p className="mt-3 rounded-lg border border-amber/30 bg-amber/5 px-3 py-2 text-xs text-amber">{note}</p>}
        </div>

        {/* results */}
        <div className="space-y-6">
          <div className="panel panel-pad relative min-h-[260px]">
            {loading && (
              <div className="absolute inset-0 z-10 grid place-items-center rounded-xl bg-ink-800/70 backdrop-blur-sm">
                <div className="flex flex-col items-center gap-3"><span className="spinner h-7 w-7 text-veritas" /><span className="label">{t("predict.scoring")}</span></div>
              </div>
            )}
            {hasResult ? (
              <>
                <div className="flex items-start justify-between">
                  <div className="flex items-center"><SectionLabel>{t("predict.risk")}</SectionLabel><Info text={t("predict.risk.tip")} /></div>
                  {b && <Tag tone={b.tone === "alarm" ? "deceit" : b.tone === "watch" ? "neutral" : "veritas"}>{b.label}</Tag>}
                </div>
                <div className="grid items-center gap-6 sm:grid-cols-[auto_1fr]">
                  <RiskGauge value={result!.risk_probability} sub={t("predict.gauge.sub")} />
                  <Baselines result={result!} t={t} />
                </div>
              </>
            ) : (
              <div className="grid h-full min-h-[220px] place-items-center text-center">
                <div><p className="text-bone-dim">{t("predict.empty.t")}</p><p className="mt-1 text-sm text-bone-faint">{t("predict.empty.b")}</p></div>
              </div>
            )}
          </div>

          {hasResult && result!.shap?.contributions?.length > 0 && (
            <div className="panel panel-pad">
              <div className="flex items-center"><SectionLabel>{t("predict.why")}</SectionLabel><Info text={t("g.shap")} /></div>
              <p className="mb-4 text-sm text-bone-dim"><Rich k="predict.why.body" /></p>
              <ShapWaterfall contributions={result!.shap.contributions} />
            </div>
          )}

          <p className="px-1 font-mono text-[10px] uppercase tracking-[0.14em] text-bone-faint">{t("predict.disclaimer")}</p>
        </div>
      </div>
    </div>
  );
}

function StatusPill({ status, label }: { status: "checking" | "online" | "offline"; label: string }) {
  const c = status === "online" ? "text-veritas border-veritas/40" : status === "offline" ? "text-amber border-amber/40" : "text-sky-600 border-sky-600/40";
  const dot = status === "online" ? "bg-veritas" : status === "offline" ? "bg-amber" : "bg-sky-500";
  return (
    <span className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 font-mono text-[10px] uppercase tracking-[0.16em] ${c}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${dot} ${status !== "online" ? "animate-pulse" : ""}`} />{label}
    </span>
  );
}

function FieldGroup({ title, fields, vitals, setField, t }: { title: string; fields: Field[]; vitals: Record<string, number | "">; setField: (k: string, v: string) => void; t: (k: string) => string }) {
  return (
    <div>
      <div className="label mb-3">{title}</div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {fields.map((f) => (
          <label key={f.key} className="block">
            <span className="mb-1 block text-[11px] text-bone-dim">{t(`f.${f.key}`)}</span>
            <div className="flex items-center rounded-lg border border-ink-400/60 bg-ink-900/60 focus-within:border-veritas/50">
              <input type="number" inputMode="decimal" min={f.min} max={f.max} step={f.step}
                value={vitals[f.key] ?? ""} onChange={(e) => setField(f.key, e.target.value)}
                className="w-full bg-transparent px-3 py-2 font-mono text-sm text-bone outline-none" />
              {f.unit && <span className="pr-2.5 font-mono text-[10px] text-bone-faint">{f.unit}</span>}
            </div>
          </label>
        ))}
      </div>
    </div>
  );
}

function Baselines({ result, t }: { result: PredictResponse; t: (k: string, v?: Record<string, string | number>) => string }) {
  const { qsofa, qsofa_flag, news2, news2_risk } = result.baselines;
  const pct = (result.risk_probability * 100).toFixed(0);
  return (
    <div className="space-y-3">
      <SectionLabel>{t("predict.vs")}</SectionLabel>
      <ScoreRow name="qSOFA" tip={t("g.qsofa")} value={`${qsofa} / 3`} flag={qsofa_flag ? t("predict.alarm") : t("predict.noalarm")} alarmed={qsofa_flag} />
      <ScoreRow name="NEWS2" tip={t("g.news2")} value={`${news2}`} flag={news2_risk} alarmed={news2_risk === "high" || news2_risk === "medium"} />
      <p className="hairline pt-3 text-sm leading-relaxed text-bone-dim">
        {qsofa_flag ? t("predict.vs.agree", { pct }) : t("predict.vs.miss", { q: qsofa, pct })}
      </p>
    </div>
  );
}

function ScoreRow({ name, value, flag, alarmed, tip }: { name: string; value: string; flag: string; alarmed: boolean; tip: string }) {
  return (
    <div className="flex items-center justify-between rounded-lg border border-ink-400/50 bg-ink-700/30 px-4 py-2.5">
      <span className="flex items-center font-mono text-xs uppercase tracking-wider text-bone-dim">{name}<Info text={tip} /></span>
      <div className="flex items-center gap-3">
        <span className="readout text-bone">{value}</span>
        <span className={`font-mono text-[10px] uppercase tracking-[0.14em] ${alarmed ? "text-deceit" : "text-veritas"}`}>{flag}</span>
      </div>
    </div>
  );
}
