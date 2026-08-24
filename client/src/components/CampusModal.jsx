import { useState } from "react";
import Modal from "./Modal";

function CampusModal({ campus, onClose, onSave }) {
  const isEdit = Boolean(campus);
  const [name, setName] = useState(campus?.name || "");
  const [emailDomain, setEmailDomain] = useState(campus?.emailDomain || "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  async function handleSubmit(event) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await onSave({ name: name.trim(), emailDomain: emailDomain.trim() });
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  }

  return (
    <Modal onClose={onClose} ariaLabel={isEdit ? "Edit Campus" : "Add Campus"}>
      <h2 className="text-base font-semibold text-ink">{isEdit ? "Edit Campus" : "Add Campus"}</h2>

      <form onSubmit={handleSubmit} className="mt-4 space-y-4">
        <div>
          <label htmlFor="campus-name" className="block text-sm font-medium text-ink">
            Name
          </label>
          <input
            id="campus-name"
            type="text"
            required
            value={name}
            onChange={(event) => setName(event.target.value)}
            className="mt-1 w-full rounded-md border border-surface-border px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
          />
        </div>

        <div>
          <label htmlFor="campus-domain" className="block text-sm font-medium text-ink">
            Email Domain
          </label>
          <input
            id="campus-domain"
            type="text"
            required
            placeholder="example.edu.in"
            value={emailDomain}
            onChange={(event) => setEmailDomain(event.target.value)}
            className="mt-1 w-full rounded-md border border-surface-border px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
          />
          <p className="mt-1 text-xs text-ink-muted">
            Students who register with an email ending in this domain are assigned to this campus.
            {isEdit && " Changing this re-checks every existing student's campus assignment."}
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

export default CampusModal;
