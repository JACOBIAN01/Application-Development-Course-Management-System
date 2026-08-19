function lineClassName(line) {
  if (line.startsWith("+++") || line.startsWith("---")) {
    return "block whitespace-pre text-ink-muted";
  }
  if (line.startsWith("@@")) {
    return "block whitespace-pre text-accent";
  }
  if (line.startsWith("+")) {
    return "block whitespace-pre bg-success/10 text-success";
  }
  if (line.startsWith("-")) {
    return "block whitespace-pre bg-danger/10 text-danger";
  }
  return "block whitespace-pre text-ink";
}

function DiffView({ patch }) {
  if (!patch) {
    return <p className="text-xs text-ink-muted">Diff not available for this file.</p>;
  }

  return (
    <pre className="overflow-x-auto rounded-md bg-surface-subtle p-3 text-xs leading-relaxed">
      <code>
        {patch.split("\n").map((line, index) => (
          <span key={index} className={lineClassName(line)}>
            {line}
          </span>
        ))}
      </code>
    </pre>
  );
}

export default DiffView;
