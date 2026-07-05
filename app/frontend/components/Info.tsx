"use client";

/** Tiny "?" bubble that reveals a plain-language explanation on hover/tap. */
export function Info({ text }: { text: string }) {
  return (
    <span className="group/info relative inline-flex align-middle">
      <span
        tabIndex={0}
        className="ml-1.5 grid h-5 w-5 cursor-help place-items-center rounded-full bg-ink-600 text-[10px] font-bold text-bone-dim transition-colors hover:bg-mint-soft hover:text-mint-deep focus:bg-mint-soft focus:text-mint-deep focus:outline-none"
      >
        ?
      </span>
      <span
        className="pointer-events-none absolute bottom-[145%] left-1/2 z-50 w-60 -translate-x-1/2 rounded-xl2 border border-ink-400 bg-white px-3.5 py-2.5 text-[12px] font-normal normal-case leading-relaxed tracking-normal text-bone opacity-0 shadow-card transition-opacity duration-150 group-hover/info:opacity-100 group-focus-within/info:opacity-100"
        role="tooltip"
      >
        {text}
      </span>
    </span>
  );
}
