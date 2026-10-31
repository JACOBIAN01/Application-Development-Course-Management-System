import { m } from "framer-motion";

// Shared admin styling, matching the viva screens. Class strings only -
// no new component layer for things Tailwind already expresses.
export const ui = {
  card: "rounded-2xl border border-surface-border/70 bg-white shadow-card",
  cardPad: "rounded-2xl border border-surface-border/70 bg-white p-6 shadow-card",
  input:
    "w-full rounded-lg border border-surface-border bg-white px-3 py-2 text-sm text-ink outline-none transition-shadow placeholder:text-ink-muted/70 focus:border-accent focus:ring-4 focus:ring-accent/10",
  select:
    "rounded-lg border border-surface-border bg-white px-3 py-2 text-sm text-ink outline-none transition-shadow focus:border-accent focus:ring-4 focus:ring-accent/10",
  label: "text-xs font-medium uppercase tracking-wider text-ink-muted",
  primaryBtn:
    "inline-flex items-center justify-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-accent disabled:cursor-not-allowed disabled:opacity-40",
  secondaryBtn:
    "inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium text-ink-muted ring-1 ring-inset ring-surface-border transition-colors hover:bg-white hover:text-ink disabled:opacity-50",
  linkAction:
    "inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-accent transition-colors hover:bg-accent/[0.07]",
  dangerAction:
    "inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-danger transition-colors hover:bg-danger/[0.06] disabled:opacity-50",
  mutedAction:
    "inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-ink-muted transition-colors hover:bg-surface-light hover:text-ink disabled:opacity-50",
  tableWrap: "overflow-hidden rounded-2xl border border-surface-border/70 bg-white shadow-card",
  thead: "sticky top-0 z-[1] border-b border-surface-border/70 bg-white/95 text-[11px] uppercase tracking-wider text-ink-muted backdrop-blur",
  th: "px-5 py-3 font-medium",
  tr: "border-b border-surface-border/60 transition-colors last:border-0 hover:bg-surface-subtle/60",
  td: "px-5 py-3",
  error: "rounded-2xl bg-danger/5 px-4 py-3 text-sm text-danger",
};

export function Skeleton({ className = "h-40", label = "Loading" }) {
  return <div className={`animate-pulse rounded-2xl bg-surface-light/60 ${className}`} aria-label={label} role="status" />;
}

export function EmptyPanel({ icon, title, hint }) {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-dashed border-surface-border bg-white/60 px-6 py-12 text-center">
      {icon && <span className="flex h-11 w-11 items-center justify-center rounded-full bg-surface-light text-primary">{icon}</span>}
      <p className="mt-3 text-sm font-medium text-ink">{title}</p>
      {hint && <p className="mt-1 text-xs text-ink-muted">{hint}</p>}
    </div>
  );
}

export function AdminStat({ label, value, tone = "default" }) {
  const toneClass = tone === "success" ? "text-success" : tone === "muted" ? "text-ink-muted" : "text-ink";
  return (
    <div className="rounded-2xl border border-surface-border/70 bg-white px-5 py-4 shadow-card">
      <p className="text-xs font-medium uppercase tracking-wider text-ink-muted">{label}</p>
      <m.p
        key={String(value)}
        initial={{ opacity: 0.4, y: 4 }}
        animate={{ opacity: 1, y: 0 }}
        className={`mt-1 text-2xl font-semibold tabular-nums tracking-tight ${toneClass}`}
      >
        {value}
      </m.p>
    </div>
  );
}
