import { useState } from "react";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import Modal from "./Modal";
import { ROLES } from "../constants/roles";
import { COOKIE_BLOCKED_MESSAGE, isMissingAuthCookie } from "../utils/authError";

function EmailEditModal({ onClose }) {
  const { user, updateEmail } = useAuth();
  const { showToast } = useToast();
  const [email, setEmail] = useState(user?.email || "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  async function handleSubmit(event) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await updateEmail(email.trim());
      showToast("Email updated successfully.");
      onClose();
    } catch (err) {
      setError(isMissingAuthCookie(err.message) ? COOKIE_BLOCKED_MESSAGE : err.message);
      setSaving(false);
    }
  }

  return (
    <Modal onClose={onClose} ariaLabel="Edit Email">
      <h2 className="text-base font-semibold text-ink">Edit Email</h2>
      {user?.role === ROLES.STUDENT && (
        <p className="mt-2 text-sm text-ink-muted">
          If your email doesn't match your official campus email, you won't be assigned a campus.
        </p>
      )}

      <form onSubmit={handleSubmit} className="mt-4 space-y-4">
        <div>
          <label htmlFor="email" className="block text-sm font-medium text-ink">
            Email
          </label>
          <input
            id="email"
            type="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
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

export default EmailEditModal;
