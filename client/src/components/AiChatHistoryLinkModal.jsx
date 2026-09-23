import { useState } from "react";
import { submitAiChatHistoryLink } from "../api/projects";
import Modal from "./Modal";
import { useToast } from "../context/ToastContext";

function AiChatHistoryLinkModal({ project, onClose, onSubmitted }) {
  const { showToast } = useToast();
  const isChange = Boolean(project.aiChatHistoryLink);
  const [url, setUrl] = useState(project.aiChatHistoryLink?.url || "");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const data = await submitAiChatHistoryLink(project.id, url);
      showToast(isChange ? "AI chat history link updated successfully." : "AI chat history link submitted successfully.");
      onSubmitted(data.project);
    } catch (err) {
      setError(err.message);
      setSubmitting(false);
    }
  }

  return (
    <Modal onClose={onClose} ariaLabel={isChange ? "Update AI Chat History Link" : "Submit AI Chat History Link"}>
      <h2 className="text-base font-semibold text-ink">
        {isChange ? "Update AI Chat History Link" : "Submit AI Chat History Link"}
      </h2>
      <p className="mt-1 text-sm text-ink-muted">for {project.type}</p>

      <form onSubmit={handleSubmit} className="mt-4 space-y-4">
        <div>
          <label htmlFor="ai-chat-history-link" className="block text-sm font-medium text-ink">
            AI Chat History Link
          </label>
          <input
            id="ai-chat-history-link"
            type="url"
            required
            placeholder="https://chat.example.com/share/..."
            value={url}
            onChange={(event) => setUrl(event.target.value)}
            className="mt-1 w-full rounded-md border border-surface-border px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
          />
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

export default AiChatHistoryLinkModal;
