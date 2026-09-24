import { useState } from "react";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import Modal from "./Modal";
import { COOKIE_BLOCKED_MESSAGE, isMissingAuthCookie } from "../utils/authError";

function UrnEditModal({ onClose }) {
  const { user, updateUrn } = useAuth();
  const { showToast } = useToast();
  const [urn, setUrn] = useState(user?.urn || "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  async function handleSubmit(event) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await updateUrn(urn.trim());
      showToast("URN updated successfully.");
      onClose();
    } catch (err) {
      setError(isMissingAuthCookie(err.message) ? COOKIE_BLOCKED_MESSAGE : err.message);
      setSaving(false);
    }
  }

  return (
    <Modal onClose={onClose} ariaLabel="Edit URN">
      <h2 className="text-base font-semibold text-ink">Edit URN</h2>
      <p className="mt-2 text-sm text-ink-muted">
        Your URN Number matches you to your marks and viva records.
      </p>

      <form onSubmit={handleSubmit} className="mt-4 space-y-4">
        <div>
          <label htmlFor="urn" className="block text-sm font-medium text-ink">
            URN Number
          </label>
          <input
            id="urn"
            type="text"
            required
            value={urn}
            onChange={(event) => setUrn(event.target.value)}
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
            disabled={saving}
            className="flex-1 rounded-md bg-primary px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-primary/90 disabled:opacity-60"
          >
            {saving ? "Saving..." : "Save"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export default UrnEditModal;
