"use client";

import { useEffect, useState } from "react";
import demoPredictions from "@/data/demo_predictions.json";
import type { DemoCase, PredictResponse } from "@/lib/types";
import { predict, checkHealth } from "@/lib/api";
import { riskBand } from "@/lib/format";
import { RiskGauge } from "@/components/charts/gauge";
import { ShapWaterfall } from "@/components/charts/bars";
import { SectionLabel, Tag } from "@/components/ui";

type Field = { key: string; label: string; unit: string; min: number; max: number; step: number };
const VITALS: Field[] = [
  { key: "heart_rate", label: "Heart rate", unit: "bpm", min: 20, max: 250, step: 1 },
  { key: "resp_rate", label: "Resp. rate", unit: "/min", min: 2, max: 80, step: 1 },
  { key: "temperature", label: "Temperature", unit: "°C", min: 30, max: 44, step: 0.1 },
  { key: "sbp", label: "Systolic BP", unit: "mmHg", min: 40, max: 260, step: 1 },
  { key: "dbp", label: "Diastolic BP", unit: "mmHg", min: 10, max: 160, step: 1 },
  { key: "map", label: "Mean art. press.", unit: "mmHg", min: 20, max: 200, step: 1 },
  { key: "spo2", label: "SpO₂", unit: "%", min: 40, max: 100, step: 1 },
  { key: "gcs", label: "GCS", unit: "", min: 3, max: 15, step: 1 },
  { key: "fio2", label: "FiO₂", unit: "", min: 0.21, max: 1, step: 0.01 },
];
const LABS: Field[] = [
  { key: "wbc", label: "WBC", unit: "10⁹/L", min: 0, max: 120, step: 0.1 },
  { key: "lactate", label: "Lactate", unit: "mmol/L", min: 0, max: 30, step: 0.1 },
  { key: "creatinine", label: "Creatinine", unit: "mg/dL", min: 0, max: 20, step: 0.1 },
  { key: "platelet", label: "Platelet", unit: "10⁹/L", min: 0, max: 1200, step: 1 },
  { key: "bilirubin", label: "Bilirubin", unit: "mg/dL", min: 0, max: 60, step: 0.1 },
];

const cases = demoPredictions as unknown as (DemoCase & { result: PredictResponse })[];
const DISCLAIMER = "Decision support only — not a diagnosis. Trained on synthetic data for demonstration.";

export default function PredictPage() {
  const [vitals, setVitals] = useState<Record<string, number | "">>(() => ({ ...cases[0].vitals }));
  const [activeCase, setActiveCase] = useState<string>(cases[0].id);
  const [result, setResult] = useState<PredictResponse | null>(cases[0].result);
  const [loading, setLoading] = useState(false);
  const [online, setOnline] = useState<boolean | null>(null);

  useEffect(() => { checkHealth().then(setOnline); }, []);

  function loadCase(c: DemoCase & { result: PredictResponse }) {
    setVitals({ ...c.vitals });
    setActiveCase(c.id);
    setResult(c.result);
  }

  function setField(k: string, raw: string) {
    setActiveCase("");
    setVitals((v) => ({ ...v, [k]: raw === "" ? "" : Number(raw) }));
  }

  async function run() {
    setLoading(true);
    const payload: Record<string, number | null> = {};
    for (const k of Object.keys(vitals)) payload[k] = vitals[k] === "" ? null : (vitals[k] as number);
    try {
      const r = await predict(payload, "physio_only");
      setResult(r);
    } catch {
      // offline fallback: if these are an unmodified demo case, use its bundle
      const bundled = cases.find((c) => c.id === activeCase);
      if (bundled) setResult(bundled.result);
      else setResult({ ...cases[0].result, risk_probability: NaN } as any);
    } finally {
      setLoading(false);
    }
  }

  const band = result && !Number.isNaN(result.risk_probability) ? riskBand(result.risk_probability) : null;

  return (
    <div className="mx-auto max-w-7xl px-6 py-10">
      <header className="mb-8 max-w-3xl">
        <SectionLabel>Page 01 · Early-warning</SectionLabel>
        <h1 className="font-display text-4xl tracking-tight text-bone md:text-5xl">Sepsis risk, explained.</h1>
        <p className="mt-4 text-bone-dim">
          Enter a patient snapshot — or load an example. VeritasSepsis returns the 6-hour risk from the
          <span className="text-veritas"> physiology model</span> (the one proven to travel across hospitals),
          shows exactly which signs drove it, and compares against qSOFA and NEWS2.
        </p>
      </header>

      {/* demo cases */}
      <div className="mb-6 flex flex-wrap items-center gap-2">
        <span className="label mr-1">Examples</span>
        {cases.map((c) => (
          <button
            key={c.id}
            onClick={() => loadCase(c)}
            className={`rounded-lg border px-3 py-1.5 text-left text-xs transition-all ${
              activeCase === c.id ? "border-veritas/60 bg-veritas/10 text-bone" : "border-ink-400/60 text-bone-dim hover:border-ink-400"
            }`}
          >
            <span className="font-medium">{c.name}</span>
          </button>
        ))}
        <span className="ml-auto flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.16em] text-bone-faint">
          <span className={`h-1.5 w-1.5 rounded-full ${online ? "bg-veritas" : online === false ? "bg-amber" : "bg-bone-faint"}`} />
          {online === null ? "checking API…" : online ? "live model" : "offline · bundled results"}
        </span>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.05fr_1fr]">
        {/* ── inputs ── */}
        <div className="panel panel-pad">
          {activeCase && (
            <p className="mb-5 rounded-lg border border-ink-400/50 bg-ink-700/40 p-3 text-sm text-bone-dim">
              {cases.find((c) => c.id === activeCase)?.description}
            </p>
          )}
          <FieldGroup title="Vital signs" fields={VITALS} vitals={vitals} setField={setField} />
          <div className="hairline my-6" />
          <FieldGroup title="Laboratory" fields={LABS} vitals={vitals} setField={setField} />

          <button onClick={run} disabled={loading} className="btn btn-primary mt-7 w-full">
            {loading ? "Scoring…" : "Predict 6-hour sepsis risk"}
          </button>
        </div>

        {/* ── results ── */}
        <div className="space-y-6">
          <div className="panel panel-pad">
            {result && !Number.isNaN(result.risk_probability) ? (
              <>
                <div className="flex items-start justify-between">
                  <SectionLabel>Predicted risk</SectionLabel>
                  {band && (
                    <Tag tone={band.tone === "alarm" ? "deceit" : band.tone === "watch" ? "neutral" : "veritas"}>
                      {band.label}
                    </Tag>
                  )}
                </div>
                <div className="grid items-center gap-6 sm:grid-cols-[auto_1fr]">
                  <RiskGauge value={result.risk_probability} />
                  <Baselines result={result} />
                </div>
              </>
            ) : (
              <p className="text-bone-dim">Start the backend or pick an example to see a prediction.</p>
            )}
          </div>

          {result && result.shap?.contributions?.length > 0 && (
            <div className="panel panel-pad">
              <SectionLabel>Why — SHAP contribution</SectionLabel>
              <p className="mb-4 text-sm text-bone-dim">
                Each bar is how much a sign moved the risk (log-odds). The model's reasoning is fully visible —
                no black box.
              </p>
              <ShapWaterfall contributions={result.shap.contributions} />
            </div>
          )}

          <p className="px-1 font-mono text-[10px] uppercase tracking-[0.14em] text-bone-faint">{DISCLAIMER}</p>
        </div>
      </div>
    </div>
  );
}

function FieldGroup({ title, fields, vitals, setField }: { title: string; fields: Field[]; vitals: Record<string, number | "">; setField: (k: string, v: string) => void }) {
  return (
    <div>
      <div className="label mb-3">{title}</div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {fields.map((f) => (
          <label key={f.key} className="block">
            <span className="mb-1 block text-[11px] text-bone-dim">{f.label}</span>
            <div className="flex items-center rounded-lg border border-ink-400/60 bg-ink-900/60 focus-within:border-veritas/50">
              <input
                type="number" inputMode="decimal" min={f.min} max={f.max} step={f.step}
                value={vitals[f.key] ?? ""}
                onChange={(e) => setField(f.key, e.target.value)}
                className="w-full bg-transparent px-3 py-2 font-mono text-sm text-bone outline-none"
              />
              {f.unit && <span className="pr-2.5 font-mono text-[10px] text-bone-faint">{f.unit}</span>}
            </div>
          </label>
        ))}
      </div>
    </div>
  );
}

function Baselines({ result }: { result: PredictResponse }) {
  const { qsofa, qsofa_flag, news2, news2_risk } = result.baselines;
  const modelPct = (result.risk_probability * 100).toFixed(0);
  return (
    <div className="space-y-3">
      <SectionLabel>Versus the rule-based scores</SectionLabel>
      <ScoreRow name="qSOFA" value={`${qsofa} / 3`} flag={qsofa_flag ? "would alarm" : "would NOT alarm"} alarmed={qsofa_flag} />
      <ScoreRow name="NEWS2" value={`${news2}`} flag={news2_risk} alarmed={news2_risk === "high" || news2_risk === "medium"} />
      <p className="hairline pt-3 text-sm leading-relaxed text-bone-dim">
        {qsofa_flag
          ? `Both the model (${modelPct}%) and qSOFA agree this patient needs attention.`
          : `qSOFA scores this patient ${qsofa}/3 — below its alarm threshold — yet the model flags ${modelPct}% risk. This is the lead time rule-based scores miss.`}
      </p>
    </div>
  );
}

function ScoreRow({ name, value, flag, alarmed }: { name: string; value: string; flag: string; alarmed: boolean }) {
  return (
    <div className="flex items-center justify-between rounded-lg border border-ink-400/50 bg-ink-700/30 px-4 py-2.5">
      <span className="font-mono text-xs uppercase tracking-wider text-bone-dim">{name}</span>
      <div className="flex items-center gap-3">
        <span className="readout text-bone">{value}</span>
        <span className={`font-mono text-[10px] uppercase tracking-[0.14em] ${alarmed ? "text-deceit" : "text-veritas"}`}>{flag}</span>
      </div>
    </div>
  );
}
