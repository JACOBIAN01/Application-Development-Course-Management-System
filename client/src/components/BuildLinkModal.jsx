import { useState } from "react";
import { submitBuildLink } from "../api/projects";
import Modal from "./Modal";
import { useToast } from "../context/ToastContext";

const EXECUTABLE_EXTENSION_BY_TYPE = {
  "Desktop Application": ".dmg",
  "Mobile Application": ".apk",
};

function BuildLinkModal({ project, onClose, onSubmitted }) {
  const { showToast } = useToast();
  const isChange = Boolean(project.buildLink);
  const [url, setUrl] = useState(project.buildLink?.url || "");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const data = await submitBuildLink(project.id, url);
      showToast(isChange ? "Build link updated successfully." : "Build link submitted successfully.");
      onSubmitted(data.project);
    } catch (err) {
      setError(err.message);
      setSubmitting(false);
    }
  }

  return (
    <Modal onClose={onClose} ariaLabel={isChange ? "Update Build Link" : "Submit Build Link"}>
      <h2 className="text-base font-semibold text-ink">
        {isChange ? "Update Build Link" : "Submit Build Link"}
      </h2>
      <p className="mt-1 text-sm text-ink-muted">for {project.type}</p>

      <form onSubmit={handleSubmit} className="mt-4 space-y-4">
        <div>
          <label htmlFor="build-link" className="block text-sm font-medium text-ink">
            Build Link
          </label>
          <input
            id="build-link"
            type="url"
            required
            placeholder="https://drive.google.com/..."
            value={url}
            onChange={(event) => setUrl(event.target.value)}
            aria-describedby="build-link-help"
            className="mt-1 w-full rounded-md border border-surface-border px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
          />
          <p id="build-link-help" className="mt-1 text-xs text-ink-muted">
            Upload your {EXECUTABLE_EXTENSION_BY_TYPE[project.type]} file to Google Drive (or similar), set sharing to
            "Anyone with the link", and paste the link here.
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

export default BuildLinkModal;
