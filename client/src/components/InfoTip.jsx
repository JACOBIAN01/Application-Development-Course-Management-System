import { useId, useState } from "react";

// Small "i" that explains something on hover and on keyboard focus.
function InfoTip({ text, label = "More information" }) {
  const id = useId();
  const [open, setOpen] = useState(false);

  return (
    <span className="relative inline-flex">
      <button
        type="button"
        aria-label={label}
        aria-describedby={id}
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => setOpen(false)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        className="flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-semibold italic leading-none text-ink-muted ring-1 ring-inset ring-surface-border transition-colors hover:bg-surface-light hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        i
      </button>
      <span
        id={id}
        role="tooltip"
        className={`absolute right-0 top-7 z-30 w-72 rounded-xl border border-surface-border/70 bg-white/95 p-3 text-left text-xs font-normal leading-relaxed text-ink shadow-[0_12px_32px_-8px_rgba(23,43,77,0.25)] backdrop-blur transition duration-150 ease-apple ${
          open ? "visible translate-y-0 opacity-100" : "invisible -translate-y-1 opacity-0"
        }`}
      >
        {text}
      </span>
    </span>
  );
}

export default InfoTip;
