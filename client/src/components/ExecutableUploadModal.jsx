import { useState } from "react";
import { submitExecutable } from "../api/projects";
import Modal from "./Modal";
import { useToast } from "../context/ToastContext";

const EXTENSION_BY_TYPE = {
  "Desktop Application": ".dmg",
  "Mobile Application": ".apk",
};

function ExecutableUploadModal({ project, onClose, onSubmitted }) {
  const { showToast } = useToast();
  const isReplace = Boolean(project.executable);
  const expectedExt = EXTENSION_BY_TYPE[project.type];
  const [file, setFile] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  function handleFileChange(event) {
    const selected = event.target.files[0] || null;
    setError(null);
    if (selected && !selected.name.toLowerCase().endsWith(expectedExt)) {
      setError(`Only ${expectedExt} files are accepted for ${project.type} projects.`);
      setFile(null);
      return;
    }
    setFile(selected);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (!file) {
      setError("Please choose a file to upload.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const data = await submitExecutable(project.id, file);
      showToast(isReplace ? "Executable replaced successfully." : "Executable submitted successfully.");
      onSubmitted(data.project);
    } catch (err) {
      setError(err.message);
      setSubmitting(false);
    }
  }

  return (
    <Modal onClose={onClose} ariaLabel={isReplace ? "Replace Executable" : "Submit Executable"}>
      <h2 className="text-base font-semibold text-ink">
        {isReplace ? "Replace Executable" : "Submit Executable"}
      </h2>
      <p className="mt-1 text-sm text-ink-muted">for {project.type}</p>

      <form onSubmit={handleSubmit} className="mt-4 space-y-4">
        <div>
          <label htmlFor="executable-file" className="block text-sm font-medium text-ink">
            {expectedExt} file
          </label>
          <input
            id="executable-file"
            type="file"
            accept={expectedExt}
            onChange={handleFileChange}
            className="mt-1 block w-full text-sm text-ink-muted file:mr-3 file:rounded-md file:border file:border-surface-border file:bg-white file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-ink hover:file:bg-surface-light"
          />
          <p className="mt-1 text-xs text-ink-muted">Maximum file size: 50MB.</p>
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
            disabled={submitting || !file}
            className="flex-1 rounded-md bg-primary px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-primary/90 disabled:opacity-60"
          >
            {submitting ? "Uploading..." : isReplace ? "Replace File" : "Submit File"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export default ExecutableUploadModal;
