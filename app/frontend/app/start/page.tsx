"use client";

import Link from "next/link";
import { useLang } from "@/lib/i18n";
import { SectionLabel } from "@/components/ui";

export default function StartPage() {
  const { t } = useLang();
  const tours = [
    { href: "/", k: "overview", tone: "" },
    { href: "/predict", k: "predict", tone: "" },
    { href: "/trust", k: "trust", tone: "" },
    { href: "/cheating-ai", k: "cheating", tone: "ring-1 ring-veritas/30" },
  ];

  return (
    <div className="mx-auto max-w-5xl px-6 py-10">
      <header className="mb-10 max-w-3xl">
        <SectionLabel>{t("start.kicker")}</SectionLabel>
        <h1 className="font-display text-4xl tracking-tight text-bone md:text-5xl">{t("start.title")}</h1>
        <p className="mt-4 text-lg leading-relaxed text-bone-dim">{t("start.lede")}</p>
      </header>

      {/* the one idea */}
      <section className="panel panel-pad mb-6">
        <div className="label-veritas mb-3">{t("start.idea.title")}</div>
        <p className="max-w-3xl leading-relaxed text-bone-dim">{t("start.idea.body")}</p>
        <div className="mt-5 grid gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-veritas/30 bg-veritas/5 p-5">
            <div className="label-veritas mb-1.5">{t("start.idea.honest")}</div>
            <p className="text-sm leading-relaxed text-bone-dim">{t("start.idea.honest.b")}</p>
          </div>
          <div className="rounded-xl border border-deceit/30 bg-deceit/5 p-5">
            <div className="label-deceit mb-1.5">{t("start.idea.cheat")}</div>
            <p className="text-sm leading-relaxed text-bone-dim">{t("start.idea.cheat.b")}</p>
          </div>
        </div>
        <p className="mt-5 font-display text-xl leading-snug text-bone">{t("start.idea.foot")}</p>
      </section>

      {/* the four pages */}
      <section className="mb-6">
        <div className="label mb-3">{t("start.tour.title")}</div>
        <div className="grid gap-4 sm:grid-cols-2">
          {tours.map((p, i) => (
            <Link key={p.k} href={p.href}
              className={`panel panel-pad group flex flex-col transition-all duration-300 hover:-translate-y-1 ${p.tone}`}>
              <div className="flex items-center gap-3">
                <span className="readout text-veritas/60 text-xs tracking-widest">0{i}</span>
                <h3 className="font-display text-xl text-bone">{t(`start.tour.${p.k}.t`)}</h3>
              </div>
              <p className="mt-2 flex-1 text-sm leading-relaxed text-bone-dim">{t(`start.tour.${p.k}.b`)}</p>
              <span className="link-underline mt-4 w-fit font-mono text-[11px] uppercase tracking-[0.16em] text-veritas">{t("start.tour.go")}</span>
            </Link>
          ))}
        </div>
      </section>

      {/* order + honest note */}
      <section className="grid gap-4 md:grid-cols-2">
        <div className="panel panel-pad">
          <div className="label-veritas mb-2">{t("start.order.title")}</div>
          <p className="leading-relaxed text-bone-dim">{t("start.order.body")}</p>
        </div>
        <div className="panel panel-pad border-amber/30">
          <div className="label mb-2 !text-amber">{t("start.note.title")}</div>
          <p className="text-sm leading-relaxed text-bone-dim">{t("start.note.body")}</p>
        </div>
      </section>

      <div className="mt-8 flex flex-wrap gap-3">
        <Link href="/predict" className="btn btn-primary">{t("start.cta.predict")}</Link>
        <Link href="/cheating-ai" className="btn btn-ghost">{t("start.cta.cheating")}</Link>
      </div>
    </div>
  );
}
