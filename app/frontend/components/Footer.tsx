"use client";

import { useLang } from "@/lib/i18n";

export function Footer() {
  const { t } = useLang();
  return (
    <footer className="mx-auto mt-16 max-w-6xl px-5 pb-10">
      <div className="hairline flex flex-col gap-2 pt-6 text-center sm:flex-row sm:items-center sm:justify-between sm:text-left">
        <p className="text-[12.5px] text-bone-faint">{t("footer.left")}</p>
        <p className="text-[12.5px] text-bone-faint">{t("footer.right")}</p>
      </div>
    </footer>
  );
}
