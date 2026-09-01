import { useState } from "react";
import Modal from "./Modal";
import TypedConfirmModal from "./TypedConfirmModal";

const MIN_PASSWORD_LENGTH = 8;

// Two-step "type email to confirm, then reveal the new password once" flow,
// shared by StudentListPage (student resets) and UserListPage (admin/teacher
// resets). `target` controls whether the flow is open; pass null to close it.
// `onReset(target, customPassword)` performs the actual API call and must
// resolve to `{ password }`.
function PasswordResetFlow({ target, onClose, onReset, warning }) {
  const [passwordMode, setPasswordMode] = useState("random");
  const [customPassword, setCustomPassword] = useState("");
  const [revealed, setRevealed] = useState(null);

  if (!target && !revealed) {
    return null;
  }

  async function handleConfirm() {
    const { password } = await onReset(target, passwordMode === "custom" ? customPassword : undefined);
    setRevealed({ target, password, wasCustom: passwordMode === "custom" });
    onClose();
  }

  function handleCloseReveal() {
    setRevealed(null);
    setPasswordMode("random");
    setCustomPassword("");
  }

  return (
    <>
      {target && !revealed && (
        <TypedConfirmModal
          title="Reset Password"
          warning={
            warning ||
            `This immediately invalidates ${target.name}'s current password. They will need the new password to log in again.`
          }
          expectedText={target.email}
          confirmLabel="Reset Password"
          onConfirm={handleConfirm}
          onClose={onClose}
          disableConfirm={passwordMode === "custom" && customPassword.length < MIN_PASSWORD_LENGTH}
        >
          <div className="mt-4 space-y-2">
            <label className="flex items-center gap-2 text-sm text-ink">
              <input
                type="radio"
                name="password-mode"
                checked={passwordMode === "random"}
                onChange={() => setPasswordMode("random")}
              />
              Generate a random password
            </label>
            <label className="flex items-center gap-2 text-sm text-ink">
              <input
                type="radio"
                name="password-mode"
                checked={passwordMode === "custom"}
                onChange={() => setPasswordMode("custom")}
              />
              Set a specific password
            </label>

            {passwordMode === "custom" && (
              <div className="pl-6">
                <input
                  type="text"
                  value={customPassword}
                  onChange={(event) => setCustomPassword(event.target.value)}
                  placeholder="New password"
                  autoComplete="off"
                  className="w-full rounded-md border border-surface-border px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
                />
                <p className="mt-1 text-xs text-ink-muted">At least {MIN_PASSWORD_LENGTH} characters.</p>
              </div>
            )}
          </div>
        </TypedConfirmModal>
      )}

      {revealed && (
        <Modal onClose={handleCloseReveal} ariaLabel="Password Reset">
          <h2 className="text-base font-semibold text-ink">Password Reset</h2>
          <p className="mt-2 text-sm text-ink-muted">
            {revealed.wasCustom
              ? `${revealed.target.name}'s password has been updated to the value below.`
              : `Share this with ${revealed.target.name} directly (chat, in person, etc.). It will not be shown again.`}
          </p>
          <div className="mt-4 flex items-center gap-2">
            <code className="flex-1 rounded-md border border-surface-border bg-surface-subtle px-3 py-2 text-sm text-ink">
              {revealed.password}
            </code>
            <button
              type="button"
              onClick={() => navigator.clipboard.writeText(revealed.password)}
              className="shrink-0 rounded-md border border-surface-border px-3 py-2 text-xs font-medium text-ink-muted transition-colors hover:bg-surface-light"
            >
              Copy
            </button>
          </div>
          <button
            type="button"
            onClick={handleCloseReveal}
            className="mt-4 w-full rounded-md bg-primary px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-primary/90"
          >
            Done
          </button>
        </Modal>
      )}
    </>
  );
}

export default PasswordResetFlow;
