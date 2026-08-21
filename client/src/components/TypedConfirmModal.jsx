import { useState } from "react";
import Modal from "./Modal";

// Shared "type X to confirm" pattern for destructive admin actions -
// forces the admin to consciously re-read and type the specific thing
// they're about to destroy, rather than a plain click-through confirm.
function TypedConfirmModal({ title, warning, expectedText, confirmLabel, onConfirm, onClose, children, disableConfirm }) {
  const [input, setInput] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  const matches = input.trim() === expectedText;

  async function handleConfirm() {
    setSubmitting(true);
    setError(null);
    try {
      await onConfirm();
    } catch (err) {
      setError(err.message);
      setSubmitting(false);
    }
  }

  return (
    <Modal onClose={onClose} ariaLabel={title}>
      <h2 className="text-base font-semibold text-ink">{title}</h2>
      <p className="mt-2 text-sm text-danger">{warning}</p>

      {children}

      <label htmlFor="typed-confirm-input" className="mt-4 block text-sm text-ink-muted">
        Type <span className="font-mono font-semibold text-ink">{expectedText}</span> to confirm.
      </label>
      <input
        id="typed-confirm-input"
        type="text"
        value={input}
        onChange={(event) => setInput(event.target.value)}
        autoFocus
        className="mt-1 w-full rounded-md border border-surface-border px-3 py-2 text-sm text-ink focus:border-danger focus:outline-none focus:ring-1 focus:ring-danger"
      />

      {error && <p className="mt-3 text-sm text-danger">{error}</p>}

      <div className="mt-4 flex gap-2">
        <button
          type="button"
          onClick={onClose}
          className="flex-1 rounded-md border border-surface-border px-4 py-2 text-sm font-medium text-ink-muted transition-colors hover:bg-surface-light"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={handleConfirm}
          disabled={!matches || disableConfirm || submitting}
          className="flex-1 rounded-md bg-danger px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-danger/90 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {submitting ? "Working..." : confirmLabel}
        </button>
      </div>
    </Modal>
  );
}

export default TypedConfirmModal;
