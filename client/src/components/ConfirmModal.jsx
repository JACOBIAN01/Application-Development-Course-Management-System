import { useState } from "react";
import { MotionModal } from "./VivaMotion";

// Plain confirm for reversible actions (cancel a booking, delete an empty
// slot). Render inside <AnimatePresence>. Destructive account actions use
// TypedConfirmModal instead.
function ConfirmModal({ title, message, confirmLabel, tone = "primary", onConfirm, onClose, children }) {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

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

  const confirmClasses = tone === "danger" ? "bg-danger hover:bg-danger/90" : "bg-primary hover:bg-accent";

  return (
    <MotionModal onClose={() => !submitting && onClose()} ariaLabel={title}>
      <h2 className="text-[17px] font-semibold tracking-tight text-ink">{title}</h2>
      {message && <p className="mt-2 text-sm leading-relaxed text-ink-muted">{message}</p>}
      {children}
      {error && <p className="mt-3 rounded-lg bg-danger/5 px-3 py-2 text-sm text-danger">{error}</p>}
      <div className="mt-6 flex justify-end gap-2">
        <button
          type="button"
          onClick={onClose}
          disabled={submitting}
          className="rounded-lg px-4 py-2 text-sm font-medium text-ink-muted transition-colors hover:bg-surface-light hover:text-ink"
        >
          Back
        </button>
        <button
          type="button"
          onClick={handleConfirm}
          disabled={submitting}
          className={`rounded-lg px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors disabled:opacity-60 ${confirmClasses}`}
        >
          {submitting ? "Working…" : confirmLabel}
        </button>
      </div>
    </MotionModal>
  );
}

export default ConfirmModal;
