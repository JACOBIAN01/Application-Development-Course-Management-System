export default function DotsLoader({ label, className = "" }) {
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <span className="flex items-center gap-1" aria-hidden="true">
        <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-current [animation-delay:-0.3s]" />
        <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-current [animation-delay:-0.15s]" />
        <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-current" />
      </span>
      {label && <span className="text-xs text-ink-muted">{label}</span>}
    </span>
  );
}
