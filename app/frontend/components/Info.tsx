"use client";

/** Tiny "?" that reveals a plain-language explanation on hover/tap.
 *  Pass already-translated text via the `text` prop (e.g. t("g.auroc")). */
export function Info({ text }: { text: string }) {
  return (
    <span className="group/info relative inline-flex align-middle">
      <span
        tabIndex={0}
        className="ml-1.5 grid h-4 w-4 cursor-help place-items-center rounded-full border border-bone-faint/50 text-[9px] text-bone-faint transition-colors hover:border-veritas hover:text-veritas focus:border-veritas focus:text-veritas focus:outline-none"
      >
        ?
      </span>
      <span
        className="pointer-events-none absolute bottom-[140%] left-1/2 z-50 w-56 -translate-x-1/2 rounded-lg border border-ink-400 bg-ink-700 px-3 py-2 text-[11.5px] font-normal normal-case leading-relaxed tracking-normal text-bone opacity-0 shadow-xl transition-opacity duration-150 group-hover/info:opacity-100 group-focus-within/info:opacity-100"
        role="tooltip"
      >
        {text}
      </span>
    </span>
  );
}
