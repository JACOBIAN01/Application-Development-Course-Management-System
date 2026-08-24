// Campus names are admin-defined and open-ended (unlike the fixed set of
// roles), so this uses one consistent neutral style rather than mapping
// specific colors per name.
function CampusBadge({ campus }) {
  if (!campus) {
    return null;
  }

  return (
    <span className="inline-flex items-center whitespace-nowrap rounded border border-surface-border bg-surface-subtle px-2 py-0.5 text-[11px] font-medium uppercase tracking-wide text-ink-muted">
      {campus}
    </span>
  );
}

export default CampusBadge;
