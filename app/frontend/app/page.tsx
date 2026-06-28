"use client";

import Link from "next/link";
import cheatingData from "@/data/cheating_ai.json";
import type { CheatingAi } from "@/lib/types";
import { Tag } from "@/components/ui";
import { useLang, Rich } from "@/lib/i18n";
import { f3 } from "@/lib/format";

const data = cheatingData as unknown as CheatingAi;

export default function Home() {
  const { t } = useLang();
  const physio = data.models.physio_only;
  const obs = data.models.obsproc_only;

  return (
    <div className="mx-auto max-w-7xl px-6">
      {/* ── Hero ── */}
      <section className="stagger relative pt-16 pb-14 md:pt-24">
        <div className="pill mb-7 w-fit">
          <span className="h-1.5 w-1.5 rounded-full bg-veritas" /> {t("home.badge")}
        </div>

        <h1 className="max-w-4xl font-display text-[40px] leading-[1.05] tracking-tight text-bone md:text-[64px]">
          {t("home.h1a")} <span className="italic text-veritas">{t("home.h1patient")}</span>
          <span className="text-bone-faint">{t("home.h1sep")}</span>
          <br className="hidden md:block" />
          {t("home.h1b")} <span className="italic text-deceit">{t("home.h1chart")}</span>?
        </h1>

        <p className="mt-7 max-w-2xl text-lg leading-relaxed text-bone-dim">
          <Rich k="home.lede" />
        </p>

        <div className="mt-9 flex flex-wrap gap-3">
          <Link href="/predict" className="btn btn-primary">{t("home.tryLive")}</Link>
          <Link href="/cheating-ai" className="btn btn-ghost">{t("home.seeCheat")}</Link>
        </div>
      </section>

      {/* ── headline numbers ── */}
      <section className="grid gap-4 py-6 md:grid-cols-3">
        <Headline kicker={t("home.card1.kicker")} tone="veritas" big={f3(physio.external.auroc)}
          unit={t("home.card1.unit")} sub={t("home.card1.sub", { drop: physio.auroc_drop_pct.toFixed(1) })} />
        <Headline kicker={t("home.card2.kicker")} tone="deceit" big={`−${obs.auroc_drop_pct.toFixed(0)}%`}
          unit={t("home.card2.unit")} sub={t("home.card2.sub", { int: obs.internal.auroc.toFixed(3), ext: obs.external.auroc.toFixed(3) })} />
        <Headline kicker={t("home.card3.kicker")} tone="amber" big={data.rq4_correlation.toFixed(2)}
          unit={t("home.card3.unit")} sub={t("home.card3.sub")} />
      </section>

      {/* ── pillars ── */}
      <section className="grid gap-4 py-12 md:grid-cols-3">
        <Pillar idx="01" href="/predict" title={t("home.pillar1.title")} body={t("home.pillar1.body")} cta={t("home.pillar1.cta")} />
        <Pillar idx="02" href="/trust" title={t("home.pillar2.title")} body={t("home.pillar2.body")} cta={t("home.pillar2.cta")} />
        <Pillar idx="03" href="/cheating-ai" title={t("home.pillar3.title")} body={t("home.pillar3.body")} cta={t("home.pillar3.cta")} highlight badge={t("home.pillar.killer")} />
      </section>

      {/* ── how it works ── */}
      <section className="panel panel-pad my-8">
        <div className="label-veritas mb-5">{t("home.how.title")}</div>
        <div className="grid gap-6 md:grid-cols-4">
          {["s1", "s2", "s3", "s4"].map((s, i) => (
            <div key={s} className="relative">
              <div className="readout mb-2 text-veritas/60 text-xs">0{i + 1}</div>
              <h3 className="font-display text-lg text-bone">{t(`home.how.${s}.t`)}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-bone-dim">{t(`home.how.${s}.b`)}</p>
            </div>
          ))}
        </div>
        <p className="hairline mt-6 pt-4 font-mono text-[10px] uppercase tracking-[0.16em] text-bone-faint">{t("home.how.foot")}</p>
      </section>
    </div>
  );
}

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

function Pillar({ idx, href, title, body, cta, highlight, badge }: { idx: string; href: string; title: string; body: string; cta: string; highlight?: boolean; badge?: string }) {
  return (
    <Link href={href} className={`panel panel-pad group flex flex-col transition-all duration-300 hover:-translate-y-1 ${highlight ? "ring-1 ring-veritas/30" : ""}`}>
      <div className="flex items-center justify-between">
        <span className="readout text-veritas/60 text-xs tracking-widest">{idx}</span>
        {highlight && badge && <Tag tone="veritas">{badge}</Tag>}
      </div>
      <h3 className="mt-4 font-display text-2xl text-bone">{title}</h3>
      <p className="mt-3 flex-1 text-sm leading-relaxed text-bone-dim">{body}</p>
      <span className="link-underline mt-5 w-fit font-mono text-[11px] uppercase tracking-[0.16em] text-veritas">{cta} →</span>
    </Link>
  );
}
