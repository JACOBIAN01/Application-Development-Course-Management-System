import { useState } from "react";
import { submitTeamRepository, verifyTeamRepository } from "../api/teams";
import Modal from "./Modal";
import { useToast } from "../context/ToastContext";

// Mirrors RepositoryModal's form exactly, but posts to the team endpoint -
// kept as a separate component rather than branching RepositoryModal so
// the individual-mode submission path stays completely untouched. Either
// teammate may submit; the one-free-submission-plus-one-change limit is
// shared by both (enforced server-side against the team's single
// repository record).
function TeamRepositoryModal({ team, repository, onClose, onSubmitted }) {
  const { showToast } = useToast();
  const isChange = Boolean(repository);

  const [url, setUrl] = useState("");
  const [publicConfirmed, setPublicConfirmed] = useState(false);
  const [consentGiven, setConsentGiven] = useState(false);
  const [deletionAcknowledged, setDeletionAcknowledged] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [verifiedRepo, setVerifiedRepo] = useState(null);
  const [verifyError, setVerifyError] = useState(null);
  const [submitError, setSubmitError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const checklistComplete = publicConfirmed && consentGiven && (!isChange || deletionAcknowledged);
  const canCheck = checklistComplete && url.trim() !== "" && !verifying;
  const canSubmit = Boolean(verifiedRepo) && !submitting;

  function handleUrlChange(event) {
    setUrl(event.target.value);
    setVerifiedRepo(null);
    setVerifyError(null);
  }

  async function handleCheckRepository() {
    setVerifying(true);
    setVerifyError(null);
    try {
      const data = await verifyTeamRepository(team.id, url);
      setVerifiedRepo(data.repository);
    } catch (err) {
      setVerifyError(err.message);
      setVerifiedRepo(null);
    } finally {
      setVerifying(false);
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitError(null);
    setSubmitting(true);
    try {
      const data = await submitTeamRepository(team.id, url);
      showToast(isChange ? "Repository changed successfully." : "Repository submitted successfully.");
      onSubmitted(data);
    } catch (err) {
      setSubmitError(err.message);
      setSubmitting(false);
    }
  }

  return (
    <Modal onClose={onClose} ariaLabel={isChange ? "Change Team Repository" : "Submit Team Repository"}>
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-ink">
            {isChange ? "Change Team Repository" : "Submit Team Repository"}
          </h2>
          <p className="mt-1 text-sm text-ink-muted">
            Shared with {team.members.filter((m) => m).map((m) => m.name).join(" and ")}
          </p>
        </div>
        <button
          onClick={onClose}
          aria-label="Close"
          className="rounded-md px-2 py-1 text-sm text-ink-muted hover:text-ink"
        >
          Close
        </button>
      </div>

      <p className="mt-4 rounded border border-surface-border bg-surface-subtle p-3 text-xs text-ink-muted">
        This repository is shared by your whole team - either of you can submit or change it, and
        you'll both see the same commit history.
      </p>

      {isChange && (
        <p className="mt-3 rounded border border-danger/30 bg-danger/5 p-3 text-xs text-danger">
          Changing your repository will permanently delete all previously synchronized commit
          history for this project. This can only be done once.
        </p>
      )}

      <form onSubmit={handleSubmit} className="mt-4 space-y-4">
        <div>
          <label htmlFor="team-repo-url" className="block text-sm font-medium text-ink">
            GitHub Repository URL
          </label>
          <input
            id="team-repo-url"
            type="url"
            required
            placeholder="https://github.com/owner/repo"
            value={url}
            onChange={handleUrlChange}
            className="mt-1 w-full rounded-md border border-surface-border px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
          />
        </div>

        <div className="space-y-2">
          <label className="flex items-start gap-2 text-xs text-ink-muted">
            <input
              type="checkbox"
              checked={publicConfirmed}
              onChange={(event) => setPublicConfirmed(event.target.checked)}
              className="mt-0.5"
            />
            This GitHub repository is public.
          </label>
          <label className="flex items-start gap-2 text-xs text-ink-muted">
            <input
              type="checkbox"
              checked={consentGiven}
              onChange={(event) => setConsentGiven(event.target.checked)}
              className="mt-0.5"
            />
            I consent to this platform accessing this repository's commit history and details.
          </label>
          {isChange && (
            <label className="flex items-start gap-2 text-xs text-ink-muted">
              <input
                type="checkbox"
                checked={deletionAcknowledged}
                onChange={(event) => setDeletionAcknowledged(event.target.checked)}
                className="mt-0.5"
              />
              I understand this will permanently delete this project's existing commit history,
              and my team can only change this repository once.
            </label>
          )}
        </div>

        <button
          type="button"
          onClick={handleCheckRepository}
          disabled={!canCheck}
          className="w-full rounded-md border border-surface-border px-4 py-2 text-sm font-medium text-ink transition-colors hover:border-accent hover:text-accent disabled:cursor-not-allowed disabled:opacity-60"
        >
          {verifying ? "Checking..." : "Check Repository"}
        </button>

        {verifyError && <p className="text-sm text-danger">{verifyError}</p>}

        {verifiedRepo && (
          <p className="rounded border border-success/30 bg-success/5 p-3 text-xs text-success">
            Verified: {verifiedRepo.fullName} is public and accessible.
          </p>
        )}

        {submitError && <p className="text-sm text-danger">{submitError}</p>}

        <button
          type="submit"
          disabled={!canSubmit}
          className="w-full rounded-md bg-primary px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {submitting ? "Submitting..." : isChange ? "Confirm Repository Change" : "Submit Repository"}
        </button>
      </form>
    </Modal>
  );
}

export default TeamRepositoryModal;
