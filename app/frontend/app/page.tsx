import Link from "next/link";
import cheatingData from "@/data/cheating_ai.json";
import type { CheatingAi } from "@/lib/types";
import { Tag } from "@/components/ui";

const data = cheatingData as unknown as CheatingAi;

export default function Home() {
  const physio = data.models.physio_only;
  const obs = data.models.obsproc_only;

  return (
    <div className="mx-auto max-w-7xl px-6">
      {/* ── Hero ── */}
      <section className="stagger relative pt-16 pb-14 md:pt-24">
        <div className="pill mb-7 w-fit">
          <span className="h-1.5 w-1.5 rounded-full bg-veritas" /> TICTA 2026 · Explainable Medical AI
        </div>

        <h1 className="max-w-4xl font-display text-[40px] leading-[1.05] tracking-tight text-bone md:text-[64px]">
          Is the model reading the{" "}
          <span className="italic text-veritas">patient</span>
          <span className="text-bone-faint">—</span>
          <br className="hidden md:block" />
          or just reading the{" "}
          <span className="italic text-deceit">chart</span>?
        </h1>

        <p className="mt-7 max-w-2xl text-lg leading-relaxed text-bone-dim">
          Sepsis models hit high accuracy by quietly learning <em className="text-bone">how often a
          patient is measured</em> — an artefact of one hospital's habits — instead of the patient's
          physiology. It looks brilliant at home and fails on transfer. VeritasSepsis predicts sepsis
          6 hours early, explains every alert, and <span className="text-veritas">proves which kind of
          model you actually have.</span>
        </p>

        <div className="mt-9 flex flex-wrap gap-3">
          <Link href="/predict" className="btn btn-primary">Try a live prediction →</Link>
          <Link href="/cheating-ai" className="btn btn-ghost">See the cheating AI</Link>
        </div>
      </section>

      {/* ── The number that tells the story ── */}
      <section className="grid gap-4 py-6 md:grid-cols-3">
        <Headline
          kicker="The honest model"
          tone="veritas"
          big={`${(physio.external.auroc).toFixed(3)}`}
          unit="AUROC on a new hospital"
          sub={`Only −${physio.auroc_drop_pct.toFixed(1)}% from home. Reads physiology — it travels.`}
        />
        <Headline
          kicker="The cheating model"
          tone="deceit"
          big={`−${obs.auroc_drop_pct.toFixed(0)}%`}
          unit="AUROC collapse on transfer"
          sub={`Best-looking at home (${obs.internal.auroc.toFixed(3)}), worst on eICU (${obs.external.auroc.toFixed(3)}). Reads the measurement process.`}
        />
        <Headline
          kicker="The link (RQ4)"
          tone="amber"
          big={`${data.rq4_correlation.toFixed(2)}`}
          unit="reliance ↔ collapse correlation"
          sub="The more a model leans on measurement behaviour, the harder it falls across hospitals."
        />
      </section>

      {/* ── Three pillars ── */}
      <section className="grid gap-4 py-12 md:grid-cols-3">
        <Pillar
          idx="01" href="/predict" title="Early-warning, explained"
          body="Enter a patient's vitals and labs. Get a 6-hour sepsis risk, a SHAP breakdown of why, and a side-by-side with qSOFA and NEWS2 — which often miss the subtle cases."
          cta="Open predictor"
        />
        <Pillar
          idx="02" href="/trust" title="Cross-hospital trust"
          body="MIMIC-IV beside eICU. Watch AUROC, AUPRC and calibration move when the model leaves the hospital it was trained in. This is the question regulators actually ask."
          cta="Open dashboard"
        />
        <Pillar
          idx="03" href="/cheating-ai" title="The cheating AI" highlight
          body="One switch. 'Reads the patient' vs 'reads the chart.' Watch the same accuracy hold — or collapse — in front of you. The clearest 30 seconds in the whole project."
          cta="Run the demo"
        />
      </section>

      {/* ── How it works strip ── */}
      <section className="panel panel-pad my-8">
        <div className="label-veritas mb-5">How the proof works</div>
        <div className="grid gap-6 md:grid-cols-4">
          {STEPS.map((s, i) => (
            <div key={s.t} className="relative">
              <div className="readout mb-2 text-veritas/60 text-xs">0{i + 1}</div>
              <h3 className="font-display text-lg text-bone">{s.t}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-bone-dim">{s.b}</p>
            </div>
          ))}
        </div>
        <p className="hairline mt-6 pt-4 font-mono text-[10px] uppercase tracking-[0.16em] text-bone-faint">
          Sepsis-3 labeling · XGBoost · SHAP (TreeExplainer) · Brier / ECE calibration · synthetic
          demonstration data — zero real patient records leave the local machine.
        </p>
      </section>
    </div>
  );
}

const STEPS = [
  { t: "Split the features", b: "Group A = real physiology (vitals, labs). Group B = the observation process (how often, how recently, whether measured at all)." },
  { t: "Train three models", b: "A only, B only, A+B — on MIMIC-IV. Each tells a different story about what the model learned." },
  { t: "Move hospitals", b: "Test on eICU (200+ sites). Measure the AUROC drop and the calibration drift under real distribution shift." },
  { t: "Trace the cause", b: "SHAP measures each model's reliance on the process. We correlate reliance with the collapse — and there it is." },
];

function Headline({ kicker, big, unit, sub, tone }: { kicker: string; big: string; unit: string; sub: string; tone: "veritas" | "deceit" | "amber" }) {
  const color = tone === "veritas" ? "text-veritas" : tone === "deceit" ? "text-deceit" : "text-amber";
  return (
    <div className="panel panel-pad">
      <div className={`label mb-4 ${tone === "veritas" ? "label-veritas" : tone === "deceit" ? "label-deceit" : ""}`}>{kicker}</div>
      <div className={`font-display text-5xl font-semibold ${color}`}>{big}</div>
      <div className="label mt-2">{unit}</div>
      <p className="mt-4 text-sm leading-relaxed text-bone-dim">{sub}</p>
    </div>
  );
}

function Pillar({ idx, href, title, body, cta, highlight }: { idx: string; href: string; title: string; body: string; cta: string; highlight?: boolean }) {
  return (
    <Link href={href} className={`panel panel-pad group flex flex-col transition-all duration-300 hover:-translate-y-1 ${highlight ? "ring-1 ring-veritas/30" : ""}`}>
      <div className="flex items-center justify-between">
        <span className="readout text-veritas/60 text-xs tracking-widest">{idx}</span>
        {highlight && <Tag tone="veritas">Killer feature</Tag>}
      </div>
      <h3 className="mt-4 font-display text-2xl text-bone">{title}</h3>
      <p className="mt-3 flex-1 text-sm leading-relaxed text-bone-dim">{body}</p>
      <span className="link-underline mt-5 w-fit font-mono text-[11px] uppercase tracking-[0.16em] text-veritas">{cta} →</span>
    </Link>
  );
}
