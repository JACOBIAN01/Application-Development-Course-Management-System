import { useEffect, useState } from "react";
import { getCommitDetail } from "../api/commits";
import DiffView from "./DiffView";

function CommitDetailModal({ projectId, sha, onClose }) {
  const [commit, setCommit] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    setCommit(null);
    setError(null);
    getCommitDetail(projectId, sha)
      .then((data) => setCommit(data.commit))
      .catch((err) => setError(err.message));
  }, [projectId, sha]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 px-4">
      <div className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-md border border-surface-border bg-white p-6">
        <div className="flex items-start justify-between gap-4">
          <h2 className="text-base font-semibold text-ink">Commit Detail</h2>
          <button
            onClick={onClose}
            aria-label="Close"
            className="rounded-md px-2 py-1 text-sm text-ink-muted hover:text-ink"
          >
            Close
          </button>
        </div>

        {error && <p className="mt-4 text-sm text-danger">Unable to load this commit. Please try again.</p>}
        {!error && !commit && <p className="mt-4 text-sm text-ink-muted">Loading commit...</p>}

        {commit && (
          <>
            <p className="mt-4 whitespace-pre-wrap text-sm font-medium text-ink">{commit.message}</p>
            <p className="mt-2 text-xs text-ink-muted">
              {commit.author} · {new Date(commit.committedAt).toLocaleString()} · +{commit.additions} -
              {commit.deletions} · {commit.filesChanged} file{commit.filesChanged === 1 ? "" : "s"} changed
            </p>
            <a
              href={commit.url}
              target="_blank"
              rel="noreferrer"
              className="mt-1 inline-block text-sm text-accent hover:underline"
            >
              View on GitHub ↗
            </a>

            <div className="mt-4 space-y-4">
              {commit.files.length === 0 && (
                <p className="text-sm text-ink-muted">No file changes available for this commit.</p>
              )}
              {commit.files.map((file) => (
                <div key={file.filename}>
                  <p className="text-xs font-medium text-ink">
                    {file.filename}{" "}
                    <span className="font-normal text-ink-muted">
                      ({file.status}, +{file.additions} -{file.deletions})
                    </span>
                  </p>
                  <div className="mt-1">
                    <DiffView patch={file.patch} />
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export default CommitDetailModal;
