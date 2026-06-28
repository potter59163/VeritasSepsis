"use client";

import { useState } from "react";
import cheatingData from "@/data/cheating_ai.json";
import shapData from "@/data/shap_global.json";
import type { CheatingAi } from "@/lib/types";
import { AnimatedNumber, SectionLabel, Tag } from "@/components/ui";
import { RelianceScatter } from "@/components/charts/scatter";
import { featureLabel } from "@/lib/format";

const data = cheatingData as unknown as CheatingAi;
const shap = shapData as any;

type Mode = "physio" | "obs";
const MODEL: Record<Mode, "physio_only" | "obsproc_only"> = { physio: "physio_only", obs: "obsproc_only" };

export default function CheatingAiPage() {
  const [mode, setMode] = useState<Mode>("obs");
  const m = data.models[MODEL[mode]];
  const cheating = mode === "obs";
  const topFeatures = shap.models[MODEL[mode]].top_features.slice(0, 6);

  return (
    <div className="mx-auto max-w-7xl px-6 py-10">
      <header className="mb-10 max-w-3xl">
        <SectionLabel>Page 03 · The killer demo</SectionLabel>
        <h1 className="font-display text-4xl tracking-tight text-bone md:text-6xl">
          Watch the AI <span className="italic text-deceit">cheat</span>.
        </h1>
        <p className="mt-5 text-lg text-bone-dim">
          Same task. Same training hospital. One switch decides what the model is allowed to look at —
          the <span className="text-veritas">patient's body</span>, or the{" "}
          <span className="text-deceit">hospital's measuring habits</span>. Then we send both to a hospital
          they've never seen. Flip it.
        </p>
      </header>

      {/* ── THE SWITCH ── */}
      <div className="flex flex-col items-center gap-4 py-2">
        <Switch mode={mode} setMode={setMode} />
        <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-bone-faint">
          currently: {cheating ? "AI that reads the chart" : "AI that reads the patient"}
        </p>
      </div>

      {/* ── THE STAGE: two hospitals ── */}
      <div className="mt-8 grid gap-5 md:grid-cols-2">
        <HospitalCard
          tag="Home hospital" name="MIMIC-IV" sub="where it was trained"
          auroc={m.internal.auroc} tone="veritas" collapsed={false}
        />
        <HospitalCard
          tag="Never seen before" name="eICU" sub="200+ different hospitals"
          auroc={m.external.auroc} tone={cheating ? "deceit" : "veritas"} collapsed={cheating}
          drop={m.auroc_drop_pct}
        />
      </div>

      {/* ── VERDICT ── */}
      <div className={`panel panel-pad mt-5 overflow-hidden transition-colors duration-500 ${cheating ? "border-deceit/40" : "border-veritas/40"}`}>
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="max-w-2xl">
            <div className={cheating ? "label-deceit" : "label-veritas"}>{cheating ? "Verdict · cannot be trusted on transfer" : "Verdict · holds across hospitals"}</div>
            <p className="mt-2 font-display text-2xl leading-snug text-bone">
              {cheating
                ? "Brilliant at home, broken away. It learned how this hospital measures, not how sepsis looks."
                : "It keeps its word at a hospital it has never seen. It learned the patient, not the paperwork."}
            </p>
          </div>
          <div className="shrink-0">
            <div className="label mb-1">AUROC drop MIMIC→eICU</div>
            <div className={`readout text-5xl font-semibold ${cheating ? "text-deceit" : "text-veritas"}`}>
              <AnimatedNumber value={-m.auroc_drop_pct} decimals={1} suffix="%" />
            </div>
          </div>
        </div>
      </div>

      {/* ── THE TELL: what it looks at + how much it cheats ── */}
      <div className="mt-5 grid gap-5 lg:grid-cols-[1fr_1.1fr]">
        <div className="panel panel-pad">
          <SectionLabel>How much it's cheating</SectionLabel>
          <p className="mb-5 text-sm text-bone-dim">
            Share of the model's decisions driven by measurement behaviour rather than physiology (from SHAP).
          </p>
          <RelianceMeter value={m.process_reliance_ratio} />
          <div className="hairline mt-5 grid grid-cols-2 gap-4 pt-4">
            <Stat k="Calibration error shift" v={`${m.ece_increase >= 0 ? "+" : ""}${(m.ece_increase * 100).toFixed(1)}pp`} tone={cheating ? "deceit" : "veritas"} />
            <Stat k="Looks best at home?" v={cheating ? "yes — and that's the trap" : "no — honestly modest"} tone={cheating ? "deceit" : "veritas"} />
          </div>
        </div>

        <div className="panel panel-pad">
          <SectionLabel>{cheating ? "What the cheat looks at" : "What the honest model looks at"}</SectionLabel>
          <p className="mb-4 text-sm text-bone-dim">
            Top signals by mean |SHAP|. {cheating ? "All of them are about the measuring, not the patient." : "All of them are real physiology."}
          </p>
          <div className="space-y-2">
            {topFeatures.map((f: any, i: number) => (
              <div key={f.feature} className="flex items-center gap-3" style={{ animation: `rise 0.4s ${0.05 * i}s both` }}>
                <span className={`h-2 w-2 shrink-0 rounded-full ${f.group === "observation" ? "bg-deceit" : "bg-veritas"}`} />
                <span className="flex-1 text-sm text-bone-dim">{featureLabel(f.feature)}</span>
                <span className={`font-mono text-[9px] uppercase tracking-[0.14em] ${f.group === "observation" ? "text-deceit" : "text-veritas"}`}>
                  {f.group === "observation" ? "process" : "physiology"}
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
            <SectionLabel>Why it happens — the law behind the trick (RQ4)</SectionLabel>
            <p className="mt-1 max-w-2xl text-sm text-bone-dim">
              Across all three models, the more a model leans on the measurement process, the harder it
              collapses across hospitals. The relationship is almost perfectly linear.
            </p>
          </div>
          <Tag tone="deceit">correlation r = {data.rq4_correlation.toFixed(2)}</Tag>
        </div>
        <RelianceScatter points={data.rq4} />
      </div>

      <p className="mt-6 text-center font-mono text-[10px] uppercase tracking-[0.18em] text-bone-faint">
        Synthetic demonstration data · the same analysis runs on real MIMIC-IV ↔ eICU locally · decision support, not diagnosis
      </p>
    </div>
  );
}

function Switch({ mode, setMode }: { mode: Mode; setMode: (m: Mode) => void }) {
  const obs = mode === "obs";
  return (
    <div className="relative flex w-full max-w-xl items-center rounded-2xl border border-ink-400/70 bg-ink-800/80 p-1.5">
      <div
        className={`absolute top-1.5 bottom-1.5 w-[calc(50%-6px)] rounded-xl transition-all duration-500 ${obs ? "translate-x-[calc(100%+0px)]" : "translate-x-0"}`}
        style={{ background: obs ? "linear-gradient(135deg,#f0623a33,#f0623a11)" : "linear-gradient(135deg,#48d6b633,#48d6b611)", boxShadow: `inset 0 0 0 1px ${obs ? "#f0623a66" : "#48d6b666"}` }}
      />
      <button onClick={() => setMode("physio")} className={`relative z-10 flex-1 rounded-xl px-4 py-3.5 text-center transition-colors ${!obs ? "text-veritas" : "text-bone-faint"}`}>
        <div className="font-display text-base font-semibold">Reads the patient</div>
        <div className="font-mono text-[9.5px] uppercase tracking-[0.16em] opacity-80">physiology only</div>
      </button>
      <button onClick={() => setMode("obs")} className={`relative z-10 flex-1 rounded-xl px-4 py-3.5 text-center transition-colors ${obs ? "text-deceit" : "text-bone-faint"}`}>
        <div className="font-display text-base font-semibold">Reads the chart</div>
        <div className="font-mono text-[9.5px] uppercase tracking-[0.16em] opacity-80">measurement process</div>
      </button>
    </div>
  );
}

function HospitalCard({ tag, name, sub, auroc, tone, collapsed, drop }: { tag: string; name: string; sub: string; auroc: number; tone: "veritas" | "deceit"; collapsed: boolean; drop?: number }) {
  const color = tone === "veritas" ? "#48d6b6" : "#f0623a";
  return (
    <div className={`panel panel-pad relative overflow-hidden transition-all duration-500 ${collapsed ? "border-deceit/50" : "border-ink-400/70"}`}>
      <div className="flex items-start justify-between">
        <div>
          <div className={`label ${tone === "veritas" ? "label-veritas" : "label-deceit"}`}>{tag}</div>
          <h3 className="mt-1 font-display text-3xl text-bone">{name}</h3>
          <p className="text-xs text-bone-faint">{sub}</p>
        </div>
        {collapsed && <Tag tone="deceit">collapsed −{drop?.toFixed(0)}%</Tag>}
      </div>

      <div className="mt-6 flex items-end justify-between">
        <div>
          <div className="label mb-1">AUROC</div>
          <div className="readout text-6xl font-semibold" style={{ color }}>
            <AnimatedNumber value={auroc} decimals={3} />
          </div>
        </div>
        {/* vertical performance bar */}
        <div className="flex h-24 w-10 items-end overflow-hidden rounded bg-ink-700/60">
          <div className="w-full rounded-t transition-all duration-700" style={{ height: `${Math.max(4, ((auroc - 0.5) / 0.5) * 100)}%`, background: `linear-gradient(180deg, ${color}, ${color}44)` }} />
        </div>
      </div>

      {collapsed && (
        <div className="mt-4 flex items-center gap-2 rounded-lg border border-deceit/30 bg-deceit/5 px-3 py-2">
          <span className="grid h-5 w-5 place-items-center rounded-full bg-deceit/20 text-deceit">!</span>
          <span className="text-xs text-bone-dim">Barely better than a coin-flip on patients it must actually help.</span>
        </div>
      )}
    </div>
  );
}

function RelianceMeter({ value }: { value: number }) {
  const tone = value > 0.5 ? "#f0623a" : value > 0.1 ? "#e8a73c" : "#48d6b6";
  return (
    <div>
      <div className="flex items-end justify-between">
        <span className="readout text-4xl font-semibold" style={{ color: tone }}>
          <AnimatedNumber value={value * 100} decimals={0} suffix="%" />
        </span>
        <span className="label">on measurement behaviour</span>
      </div>
      <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-ink-700">
        <div className="h-full rounded-full transition-all duration-700" style={{ width: `${value * 100}%`, background: `linear-gradient(90deg, #48d6b6, ${tone})` }} />
      </div>
      <div className="mt-1.5 flex justify-between font-mono text-[9px] uppercase tracking-[0.14em] text-bone-faint">
        <span>reads the patient</span>
        <span>reads the chart</span>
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
