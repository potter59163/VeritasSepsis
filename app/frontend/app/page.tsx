"use client";

import Link from "next/link";
import { useState } from "react";
import demoPredictions from "@/data/demo_predictions.json";
import type { DemoCase, PredictResponse } from "@/lib/types";
import { predict, ValidationError } from "@/lib/api";
import { riskNum } from "@/lib/format";
import { RiskGauge } from "@/components/charts/gauge";
import { ShapWaterfall } from "@/components/charts/bars";
import { SectionLabel, Tag } from "@/components/ui";
import { useBackend } from "@/components/backend";
import { Info } from "@/components/Info";
import { Icon, type IconName } from "@/components/Icon";
import { useLang, Rich } from "@/lib/i18n";

type Field = { key: string; unit: string; min: number; max: number; step: number; icon: IconName; required?: boolean };
const VITALS: Field[] = [
  { key: "heart_rate", unit: "bpm", min: 20, max: 250, step: 1, icon: "heart", required: true },
  { key: "resp_rate", unit: "/min", min: 2, max: 80, step: 1, icon: "wind", required: true },
  { key: "temperature", unit: "°C", min: 30, max: 44, step: 0.1, icon: "thermometer", required: true },
  { key: "sbp", unit: "mmHg", min: 40, max: 260, step: 1, icon: "droplet", required: true },
  { key: "dbp", unit: "mmHg", min: 10, max: 160, step: 1, icon: "droplet" },
  { key: "map", unit: "mmHg", min: 20, max: 200, step: 1, icon: "droplet" },
  { key: "spo2", unit: "%", min: 40, max: 100, step: 1, icon: "activity", required: true },
  { key: "gcs", unit: "", min: 3, max: 15, step: 1, icon: "brain" },
  { key: "fio2", unit: "", min: 0.21, max: 1, step: 0.01, icon: "wind" },
];
const LABS: Field[] = [
  { key: "wbc", unit: "10⁹/L", min: 0, max: 120, step: 0.1, icon: "bug" },
  { key: "lactate", unit: "mmol/L", min: 0, max: 30, step: 0.1, icon: "flask", required: true },
  { key: "creatinine", unit: "mg/dL", min: 0, max: 20, step: 0.1, icon: "testTube" },
  { key: "platelet", unit: "10⁹/L", min: 0, max: 1200, step: 1, icon: "droplet" },
  { key: "bilirubin", unit: "mg/dL", min: 0, max: 60, step: 0.1, icon: "droplet" },
];
const ALL_FIELDS = [...VITALS, ...LABS];
const REQUIRED_KEYS = ALL_FIELDS.filter((f) => f.required).map((f) => f.key);

const cases = demoPredictions as unknown as (DemoCase & { result: PredictResponse })[];

const CASE_ICON: Record<string, IconName> = {
  deteriorating: "frown", stable: "smile", occult: "helpCircle", chronic: "dna",
};
const BAND_ICON = { high: "frown", watch: "meh", low: "smile" } as const;

function band(p: number, t: (k: string) => string) {
  if (p >= 0.5) return { label: t("predict.band.high"), tone: "alarm" as const, icon: BAND_ICON.high };
  if (p >= 0.2) return { label: t("predict.band.watch"), tone: "watch" as const, icon: BAND_ICON.watch };
  return { label: t("predict.band.low"), tone: "ok" as const, icon: BAND_ICON.low };
}

export default function Home() {
  const { t } = useLang();
  const { status } = useBackend();
  const [vitals, setVitals] = useState<Record<string, number | "">>(() => ({ ...cases[0].vitals }));
  const [activeCase, setActiveCase] = useState<string>(cases[0].id);
  const [result, setResult] = useState<PredictResponse | null>(cases[0].result);
  const [resultSource, setResultSource] = useState<"precomputed" | "live">("precomputed");
  const [loading, setLoading] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [missing, setMissing] = useState<Set<string>>(new Set());

  function loadCase(c: DemoCase & { result: PredictResponse }) {
    setVitals({ ...c.vitals }); setActiveCase(c.id); setResult(c.result); setResultSource("precomputed"); setNote(null); setMissing(new Set());
  }
  function setField(k: string, raw: string) {
    setActiveCase("");
    setVitals((v) => ({ ...v, [k]: raw === "" ? "" : Number(raw) }));
    setMissing((m) => { if (!m.has(k)) return m; const next = new Set(m); next.delete(k); return next; });
  }
  async function run() {
    const empty = new Set(REQUIRED_KEYS.filter((k) => vitals[k] === "" || vitals[k] === undefined));
    if (empty.size > 0) {
      setMissing(empty);
      setNote(t("predict.missing"));
      return;
    }
    const outOfRange = new Set(
      ALL_FIELDS.filter((f) => {
        const v = vitals[f.key];
        return v !== "" && v !== undefined && (v < f.min || v > f.max);
      }).map((f) => f.key),
    );
    if (outOfRange.size > 0) {
      setMissing(outOfRange);
      setNote(t("predict.invalid"));
      return;
    }
    setLoading(true); setNote(null);
    const payload: Record<string, number | null> = {};
    for (const k of Object.keys(vitals)) payload[k] = vitals[k] === "" ? null : (vitals[k] as number);
    try { setResult(await predict(payload, "physio_only")); setResultSource("live"); }
    catch (err) {
      if (err instanceof ValidationError) {
        setMissing(new Set(err.fields.map((f) => f.field)));
        setNote(t("predict.invalid"));
        return;
      }
      const bundled = cases.find((c) => c.id === activeCase);
      if (bundled) { setResult(bundled.result); setResultSource("precomputed"); setNote(t("predict.offline.bundled")); }
      else setNote(t("predict.offline.custom"));
    } finally { setLoading(false); }
  }

  const hasResult = !!result && !Number.isNaN(result.risk_probability);
  const b = hasResult ? band(result!.risk_probability, t) : null;

  return (
    <div className="mx-auto max-w-6xl px-5 py-10">
      {/* ── Hero ── */}
      <header className="stagger mb-8 max-w-2xl">
        <div className="chip mb-4 w-fit !py-1 !text-xs"><Icon name="sprout" size={14} className="text-mint" /> {t("home.eyebrow")}</div>
        <h1 className="font-display text-[32px] font-bold leading-[1.15] text-bone md:text-[46px]">{t("home.title")}</h1>
        <p className="mt-3 text-base leading-relaxed text-bone-dim md:text-lg">{t("home.sub")}</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <span className="chip !py-1 text-xs"><Icon name="clock" size={14} className="text-mint" /> {t("home.chip1")}</span>
          <span className="chip !py-1 text-xs"><Icon name="search" size={14} className="text-mint" /> {t("home.chip2")}</span>
          <span className="chip !py-1 text-xs"><Icon name="shieldCheck" size={14} className="text-mint" /> {t("home.chip3")}</span>
        </div>
      </header>

      {/* ── Step 1: choose a patient ── */}
      <div className="mb-6">
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
          <span className="eyebrow">{t("predict.step1")}</span>
          <StatusPill status={status} label={t(`predict.status.${status}`)} />
        </div>
        <div className="flex flex-wrap gap-2">
          {cases.map((c) => (
            <button key={c.id} onClick={() => loadCase(c)}
              aria-pressed={activeCase === c.id}
              className={`chip ${activeCase === c.id ? "chip-active" : ""}`}>
              <Icon name={CASE_ICON[c.id]} size={15} />
              <span className="font-medium">{t(`case.${c.id}.name`)}</span>
            </button>
          ))}
        </div>
        <p className="mt-2 text-xs italic text-bone-faint">{t("predict.step1.note")}</p>
      </div>

      {/* ── The tool: inputs + result ── */}
      <div className="grid gap-5 lg:grid-cols-[1.05fr_1fr]">
        <div className="card card-pad">
          <div className="eyebrow mb-3">{t("predict.step2")}</div>
          {activeCase && (
            <p className="mb-5 rounded-xl2 bg-mint-soft p-3 text-sm text-mint-deep">{t(`case.${activeCase}.desc`)}</p>
          )}
          <FieldGroup title={t("predict.vitals")} fields={VITALS} vitals={vitals} setField={setField} t={t} missing={missing} />
          <div className="hairline my-6" />
          <FieldGroup title={t("predict.labs")} fields={LABS} vitals={vitals} setField={setField} t={t} missing={missing} />
          <button onClick={run} disabled={loading} className="btn btn-primary mt-7 w-full disabled:opacity-60">
            {loading ? <><span className="spinner h-3.5 w-3.5" /> {t("predict.scoring")}</> : t("predict.button")}
          </button>
          {note && <p id="field-warning" className="mt-3 rounded-xl2 bg-sun-soft px-3 py-2.5 text-xs text-bone-dim">{note}</p>}
        </div>

        <div className="space-y-5">
          {result?.input_check?.flagged && (
            <div className="card card-pad border-2 border-coral/40 bg-coral-soft/50">
              <div className="flex items-start gap-2.5">
                <Icon name="alertTriangle" size={18} className="mt-0.5 shrink-0 text-coral-deep" />
                <div>
                  <div className="eyebrow !text-coral-deep">{t("predict.ood")}</div>
                  <p className="mt-1 text-sm text-bone-dim">
                    {t("predict.ood.body", { var: result.input_check.top_variable ? t(`f.${result.input_check.top_variable}`) : t("predict.ood.inputs") })}
                  </p>
                </div>
              </div>
            </div>
          )}
          <div className="card card-pad relative min-h-[260px]">
            {loading && (
              <div className="absolute inset-0 z-10 grid place-items-center rounded-xl2 bg-white/80 backdrop-blur-sm">
                <div className="flex flex-col items-center gap-3"><span className="spinner h-7 w-7 text-mint" /><span className="label">{t("predict.scoring")}</span></div>
              </div>
            )}
            {hasResult ? (
              <>
                <div className="flex items-start justify-between">
                  <div className="flex items-center"><SectionLabel>{t("predict.risk")}</SectionLabel><Info text={t("predict.risk.tip")} /></div>
                  {b && <Tag tone={b.tone === "alarm" ? "deceit" : b.tone === "watch" ? "sun" : "veritas"}><Icon name={b.icon} size={13} /> {b.label}</Tag>}
                </div>
                <div className="mb-4 mt-1"><SourceBadge source={resultSource} t={t} /></div>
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
            <div className="card card-pad">
              <div className="flex items-center"><SectionLabel>{t("predict.why")}</SectionLabel><Info text={t("g.shap")} /></div>
              <p className="mb-4 text-sm text-bone-dim"><Rich k="predict.why.body" /></p>
              <ShapWaterfall contributions={result!.shap.contributions} />
            </div>
          )}
          <p className="px-1 text-[11px] text-bone-faint">{t("predict.disclaimer")}</p>
        </div>
      </div>

      {/* ── Teaser → features page ── */}
      <Link href="/features" className="card card-pad group mt-8 flex flex-col items-start gap-3 transition-transform hover:-translate-y-0.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <Icon name="sparkles" size={22} className="mt-0.5 shrink-0 text-mint" />
          <div>
            <h3 className="font-display text-lg font-bold text-bone">{t("home.teaser.title")}</h3>
            <p className="mt-1 text-sm text-bone-dim">{t("home.teaser.body")}</p>
          </div>
        </div>
        <span className="btn btn-primary btn-sm shrink-0">{t("home.teaser.cta")}</span>
      </Link>
    </div>
  );
}

function SourceBadge({ source, t }: { source: "precomputed" | "live"; t: (k: string) => string }) {
  const live = source === "live";
  const c = live ? "text-mint-deep border-mint/40 bg-mint-soft" : "text-sun border-sun/40 bg-sun-soft";
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-pill border px-2.5 py-1 font-display text-[11px] font-semibold ${c}`}>
      <Icon name={live ? "activity" : "clock"} size={13} />
      {t(live ? "predict.source.live" : "predict.source.precomputed")}
      <Info text={t(live ? "predict.source.live.tip" : "predict.source.precomputed.tip")} />
    </span>
  );
}

function StatusPill({ status, label }: { status: "checking" | "online" | "offline"; label: string }) {
  const c = status === "online" ? "text-mint-deep border-mint/40 bg-mint-soft" : status === "offline" ? "text-sun border-sun/40 bg-sun-soft" : "text-sky-600 border-sky-600/30 bg-sky-50";
  const dot = status === "online" ? "bg-mint" : status === "offline" ? "bg-sun" : "bg-sky-500";
  return (
    <span className={`inline-flex items-center gap-2 rounded-pill border px-3 py-1 text-[11px] font-semibold ${c}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${dot} ${status !== "online" ? "animate-pulse" : ""}`} />{label}
    </span>
  );
}

function FieldGroup({ title, fields, vitals, setField, t, missing }: { title: string; fields: Field[]; vitals: Record<string, number | "">; setField: (k: string, v: string) => void; t: (k: string) => string; missing: Set<string> }) {
  return (
    <div>
      <div className="label mb-3">{title}</div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {fields.map((f) => {
          const isMissing = missing.has(f.key);
          return (
            <label key={f.key} className="block">
              <span className="mb-1 flex items-center gap-1 text-[11.5px] text-bone-dim">
                <Icon name={f.icon} size={13} className="text-bone-faint" />
                {t(`f.${f.key}`)}
                {f.required
                  ? <>
                      <span className="font-semibold text-coral-deep" aria-hidden="true">*</span>
                      <span className={`h-1.5 w-1.5 rounded-full ${isMissing ? "bg-coral" : "bg-mint/70"}`} title={t("predict.required")} />
                    </>
                  : <span className="text-[9px] text-bone-faint">({t("predict.optional")})</span>}
              </span>
              <div className="flex items-center">
                <input type="number" inputMode="decimal" min={f.min} max={f.max} step={f.step}
                  value={vitals[f.key] ?? ""} onChange={(e) => setField(f.key, e.target.value)}
                  aria-required={f.required ? "true" : undefined}
                  aria-invalid={isMissing ? "true" : undefined}
                  aria-describedby={isMissing ? "field-warning" : undefined}
                  className={`field ${isMissing ? "!border-coral/60 !bg-coral-soft" : ""}`} />
              </div>
              {f.unit && <span className="mt-1 block text-[10px] text-bone-faint">{f.unit}</span>}
            </label>
          );
        })}
      </div>
    </div>
  );
}

function Baselines({ result, t }: { result: PredictResponse; t: (k: string, v?: Record<string, string | number>) => string }) {
  const { qsofa, qsofa_flag, news2, news2_risk } = result.baselines;
  const pct = riskNum(result.risk_probability);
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
    <div className="flex items-center justify-between rounded-xl2 bg-cream-well px-4 py-2.5">
      <span className="flex items-center text-xs font-semibold uppercase tracking-wide text-bone-dim">{name}<Info text={tip} /></span>
      <div className="flex items-center gap-3">
        <span className="readout font-semibold text-bone">{value}</span>
        <span className={`text-[11px] font-semibold ${alarmed ? "text-coral-deep" : "text-mint-deep"}`}>{flag}</span>
      </div>
    </div>
  );
}
