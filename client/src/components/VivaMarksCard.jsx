import { useEffect, useState } from "react";
import { getMyVivaMarks } from "../api/viva";

function formatMark(mark) {
  return mark === null || mark === undefined ? "Not Evaluated" : mark;
}

function VivaMarksCard() {
  const [viva, setViva] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    getMyVivaMarks()
      .then((data) => setViva(data.viva))
      .catch((err) => setError(err.message));
  }, []);

  return (
    <div className="rounded-md border border-surface-border bg-white p-5">
      <h2 className="text-sm font-semibold text-ink">Viva Marks</h2>

      {error && <p className="mt-2 text-sm text-danger">Unable to load viva marks. Please try again.</p>}
      {!error && !viva && <p className="mt-2 text-sm text-ink-muted">Loading viva marks...</p>}

      {viva && (
        <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
          <div>
            <dt className="text-xs uppercase tracking-wide text-ink-muted">Viva 1</dt>
            <dd className="mt-0.5 font-medium text-ink">{formatMark(viva.viva1)}</dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-wide text-ink-muted">Viva 2</dt>
            <dd className="mt-0.5 font-medium text-ink">{formatMark(viva.viva2)}</dd>
          </div>
        </dl>
      )}
    </div>
  );
}

export default VivaMarksCard;
