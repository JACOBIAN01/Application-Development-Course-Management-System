import { useEffect, useState } from "react";
import { listProblemStatements, selectProblemStatement } from "../api/problemStatements";
import Modal from "./Modal";

function ProblemStatementModal({ project, onClose, onSelected }) {
  const isChange = Boolean(project.problemStatement);
  const [problemStatements, setProblemStatements] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [selectingId, setSelectingId] = useState(null);
  const [selectError, setSelectError] = useState(null);
  const [expandedIds, setExpandedIds] = useState(new Set());

  useEffect(() => {
    listProblemStatements(project.type)
      .then((data) => setProblemStatements(data.problemStatements))
      .catch((err) => setLoadError(err.message));
  }, [project.type]);

  function toggleDescription(sheetId) {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(sheetId)) {
        next.delete(sheetId);
      } else {
        next.add(sheetId);
      }
      return next;
    });
  }

  async function handleSelect(sheetId) {
    setSelectError(null);
    setSelectingId(sheetId);
    try {
      const data = await selectProblemStatement(project.id, sheetId);
      onSelected(data.project);
    } catch (err) {
      setSelectError(err.message);
      setSelectingId(null);
    }
  }

  return (
    <Modal onClose={onClose} ariaLabel="Select a Problem Statement" maxWidthClassName="max-w-2xl">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-ink">
            {isChange ? "Change Problem Statement" : "Select a Problem Statement"}
          </h2>
          <p className="mt-1 text-sm text-ink-muted">for {project.type}</p>
        </div>
        <button
          onClick={onClose}
          aria-label="Close"
          className="rounded-md px-2 py-1 text-sm text-ink-muted hover:text-ink"
        >
          Close
        </button>
      </div>

      {isChange && (
        <p className="mt-4 rounded border border-surface-border bg-surface-subtle p-3 text-xs text-ink-muted">
          This is your one allowed change. You will not be able to change your problem statement
          again after this.
        </p>
      )}

      {selectError && <p className="mt-4 text-sm text-danger">{selectError}</p>}

      {loadError && <p className="mt-4 text-sm text-danger">Unable to load problem statements. Please try again.</p>}

      {!loadError && !problemStatements && (
        <p className="mt-4 text-sm text-ink-muted">Loading problem statements...</p>
      )}

      {problemStatements && problemStatements.length === 0 && (
        <p className="mt-4 text-sm text-ink-muted">No problem statements are currently available.</p>
      )}

      {problemStatements && problemStatements.length > 0 && (
        <ul className="mt-4 space-y-3">
          {problemStatements.map((ps) => {
            const isExpanded = expandedIds.has(ps.sheetId);
            return (
              <li key={ps.sheetId} className="rounded-md border border-surface-border p-4">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-semibold text-ink">{ps.title}</h3>
                      {ps.shared && (
                        <span className="inline-flex items-center whitespace-nowrap rounded border border-success/20 bg-success/10 px-2 py-0.5 text-[11px] font-medium uppercase tracking-wide text-success">
                          Open to Everyone
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleDescription(ps.sheetId)}
                      className="mt-1 text-xs font-medium text-accent hover:underline"
                    >
                      {isExpanded ? "Hide Description" : "Read Description"}
                    </button>
                    {isExpanded && <p className="mt-2 text-sm text-ink-muted">{ps.description}</p>}
                  </div>
                  <button
                    onClick={() => handleSelect(ps.sheetId)}
                    disabled={selectingId !== null}
                    className="shrink-0 rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-primary/90 disabled:opacity-60"
                  >
                    {selectingId === ps.sheetId ? "Selecting..." : "Select"}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Modal>
  );
}

export default ProblemStatementModal;
