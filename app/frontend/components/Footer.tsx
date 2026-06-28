"use client";

import { useLang } from "@/lib/i18n";

export function Footer() {
  const { t } = useLang();
  return (
    <footer className="mx-auto mt-24 max-w-7xl px-6 pb-12">
      <div className="hairline pt-6 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <p className="font-mono text-[10.5px] uppercase tracking-[0.2em] text-bone-faint">{t("footer.left")}</p>
        <p className="font-mono text-[10.5px] uppercase tracking-[0.2em] text-bone-faint">{t("footer.right")}</p>
      </div>
    </footer>
  );
}
