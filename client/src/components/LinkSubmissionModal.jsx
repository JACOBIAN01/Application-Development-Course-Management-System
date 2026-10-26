import { useState } from "react";
import Modal from "./Modal";
import { useToast } from "../context/ToastContext";

// Shared by the Build Link (Desktop/Mobile) and Submission Link (Major
// Project) fields - both are plain self-reported http/https links with no
// change limit.
function LinkSubmissionModal({ project, label, currentUrl, submit, helpText, onClose, onSubmitted }) {
  const { showToast } = useToast();
  const isChange = Boolean(currentUrl);
  const [url, setUrl] = useState(currentUrl || "");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const title = `${isChange ? "Update" : "Submit"} ${label}`;

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const data = await submit(project.id, url);
      showToast(`${label} ${isChange ? "updated" : "submitted"} successfully.`);
      onSubmitted(data.project);
    } catch (err) {
      setError(err.message);
      setSubmitting(false);
    }
  }

  return (
    <Modal onClose={onClose} ariaLabel={title}>
      <h2 className="text-base font-semibold text-ink">{title}</h2>
      <p className="mt-1 text-sm text-ink-muted">for {project.type}</p>

      <form onSubmit={handleSubmit} className="mt-4 space-y-4">
        <div>
          <label htmlFor="link-submission-url" className="block text-sm font-medium text-ink">
            {label}
          </label>
          <input
            id="link-submission-url"
            type="url"
            required
            placeholder="https://drive.google.com/..."
            value={url}
            onChange={(event) => setUrl(event.target.value)}
            aria-describedby="link-submission-help"
            className="mt-1 w-full rounded-md border border-surface-border px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
          />
          <p id="link-submission-help" className="mt-1 text-xs text-ink-muted">
            {helpText}
          </p>
        </div>

        {error && <p className="text-sm text-danger">{error}</p>}

        <div className="flex gap-2">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-md border border-surface-border px-4 py-2 text-sm font-medium text-ink-muted transition-colors hover:bg-surface-light"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="flex-1 rounded-md bg-primary px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-primary/90 disabled:opacity-60"
          >
            {submitting ? "Saving..." : isChange ? "Update Link" : "Submit Link"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export default LinkSubmissionModal;
