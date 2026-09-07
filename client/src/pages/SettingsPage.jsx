import { useEffect, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { getSettings, updateSyncFrequency, syncNow, updateDeadlines } from "../api/settings";
import { useAuth } from "../context/AuthContext";
import AppHeader from "../components/AppHeader";

const FREQUENCY_LABELS = {
  once_per_week: "Once per week",
  twice_per_week: "Twice per week",
  three_times_per_week: "Three times per week",
};

// Mirrors the fixed set of PROJECT_TYPES defined server-side
// (server/src/constants/index.js) - there is no client-side shared
// constants module, matching how FREQUENCY_LABELS above is already
// hand-mirrored rather than fetched from the server.
const PROJECT_TYPES = ["Major Project", "Terminal Application", "Desktop Application", "Mobile Application"];

// datetime-local inputs work in the browser's local time and expect
// "YYYY-MM-DDTHH:mm" with no timezone suffix.
function toLocalInputValue(isoString) {
  if (!isoString) return "";
  const date = new Date(isoString);
  const offsetMs = date.getTimezoneOffset() * 60 * 1000;
  return new Date(date.getTime() - offsetMs).toISOString().slice(0, 16);
}

function formatLastSweep(lastSweep) {
  if (!lastSweep || !lastSweep.ranAt) {
    return "Never run yet.";
  }

  const when = new Date(lastSweep.ranAt).toLocaleString();
  const kind = lastSweep.forced ? "Manually triggered" : "Automatic";
  return `${kind} · ${when} · ${lastSweep.synced} synced, ${lastSweep.failed} failed, out of ${lastSweep.projectsChecked} project${lastSweep.projectsChecked === 1 ? "" : "s"} checked.`;
}

function SettingsPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [availableFrequencies, setAvailableFrequencies] = useState(null);
  const [selected, setSelected] = useState("");
  const [lastSweep, setLastSweep] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(null);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState(null);
  const [deadlines, setDeadlines] = useState({});
  const [savingDeadlines, setSavingDeadlines] = useState(false);
  const [deadlinesError, setDeadlinesError] = useState(null);
  const [deadlinesSuccess, setDeadlinesSuccess] = useState(false);

  useEffect(() => {
    getSettings()
      .then((data) => {
        setAvailableFrequencies(data.availableFrequencies);
        setSelected(data.settings.syncFrequency);
        setLastSweep(data.settings.lastSweep);
        setDeadlines(data.settings.deadlines || {});
      })
      .catch((err) => setLoadError(err.message));
  }, []);

  if (user && user.role !== "admin" && user.role !== "teacher") {
    return <Navigate to="/" replace />;
  }

  const canEditFrequency = user?.role === "admin";
  const canEditDeadlines = user?.role === "admin";

  async function handleSaveDeadlines(event) {
    event.preventDefault();
    setSavingDeadlines(true);
    setDeadlinesError(null);
    setDeadlinesSuccess(false);
    try {
      const data = await updateDeadlines(deadlines);
      setDeadlines(data.settings.deadlines);
      setDeadlinesSuccess(true);
    } catch (err) {
      setDeadlinesError(err.message);
    } finally {
      setSavingDeadlines(false);
    }
  }

  async function handleSave(event) {
    event.preventDefault();
    setSaving(true);
    setSaveError(null);
    setSaveSuccess(false);
    try {
      await updateSyncFrequency(selected);
      setSaveSuccess(true);
    } catch (err) {
      setSaveError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleSyncNow() {
    setSyncing(true);
    setSyncError(null);
    try {
      const data = await syncNow();
      setLastSweep(data.settings.lastSweep);
    } catch (err) {
      setSyncError(err.message);
    } finally {
      setSyncing(false);
    }
  }

  return (
    <div className="min-h-screen bg-surface-subtle">
      <AppHeader
        back={
          <button onClick={() => navigate(-1)} className="text-sm font-medium text-accent hover:underline">
            ← Back
          </button>
        }
      />

      <main className="mx-auto max-w-5xl px-6 py-8">
        <h1 className="text-lg font-semibold text-ink">Config</h1>
        <p className="mt-1 text-sm text-ink-muted">
          Platform-wide configuration: commit synchronization and project submission deadlines.
        </p>

        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
          <section className="rounded-md border border-surface-border bg-white p-5">
            <h2 className="text-sm font-semibold text-ink">Commit Synchronization</h2>
            {loadError && (
              <p className="mt-2 text-sm text-danger">Unable to load settings. Please try again.</p>
            )}
            {!loadError && !availableFrequencies && (
              <p className="mt-2 text-sm text-ink-muted">Loading settings...</p>
            )}

            {availableFrequencies && (
              <>
                <div className="mt-3 rounded border border-surface-border bg-surface-subtle p-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
                    Current Status
                  </p>
                  <p className="mt-1 text-sm text-ink">
                    Automatic frequency: {FREQUENCY_LABELS[selected] || selected}
                  </p>
                  <p className="mt-1 text-xs text-ink-muted">{formatLastSweep(lastSweep)}</p>
                </div>

                {canEditFrequency && (
                  <form onSubmit={handleSave} className="mt-5">
                    <label htmlFor="syncFrequency" className="text-sm font-medium text-ink">
                      Commit synchronization frequency
                    </label>
                    <select
                      id="syncFrequency"
                      value={selected}
                      onChange={(event) => setSelected(event.target.value)}
                      className="mt-2 block w-full rounded-md border border-surface-border px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none"
                    >
                      {availableFrequencies.map((frequency) => (
                        <option key={frequency} value={frequency}>
                          {FREQUENCY_LABELS[frequency] || frequency}
                        </option>
                      ))}
                    </select>
                    <p className="mt-2 text-xs text-ink-muted">
                      This only controls which projects are considered "due" when a sync runs — it
                      does not change how often syncing is triggered. The trigger itself (a GitHub
                      Actions scheduled workflow) runs on its own fixed schedule and is not affected
                      by changing this setting.
                    </p>

                    {saveError && <p className="mt-3 text-sm text-danger">{saveError}</p>}
                    {saveSuccess && (
                      <p className="mt-3 text-sm text-success">Sync frequency updated successfully.</p>
                    )}

                    <button
                      type="submit"
                      disabled={saving}
                      className="mt-4 rounded-md bg-primary px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-primary/90 disabled:opacity-60"
                    >
                      {saving ? "Saving..." : "Save"}
                    </button>
                  </form>
                )}

                <div className="mt-5 border-t border-surface-border pt-5">
                  <p className="text-sm font-medium text-ink">Manual synchronization</p>
                  <p className="mt-1 text-xs text-ink-muted">
                    Immediately syncs every project with a submitted repository, regardless of the
                    schedule above. Does not change the automatic frequency.
                  </p>

                  {syncError && <p className="mt-3 text-sm text-danger">{syncError}</p>}

                  <button
                    type="button"
                    onClick={handleSyncNow}
                    disabled={syncing}
                    className="mt-3 rounded-md border border-surface-border px-4 py-2 text-sm font-medium text-ink transition-colors hover:border-accent hover:text-accent disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {syncing ? "Syncing..." : "Sync Now"}
                  </button>
                </div>
              </>
            )}
          </section>

          <section className="rounded-md border border-surface-border bg-white p-5">
            <h2 className="text-sm font-semibold text-ink">Submission Deadlines</h2>
            <p className="mt-1 text-xs text-ink-muted">
              Applies to every student's project of each type. Leave a field blank to remove its
              deadline. Deadlines are informational — late submissions are still accepted.
            </p>

            <form onSubmit={handleSaveDeadlines} className="mt-4 space-y-4">
              {PROJECT_TYPES.map((type) => (
                <div key={type}>
                  <label htmlFor={`deadline-${type}`} className="block text-sm font-medium text-ink">
                    {type}
                  </label>
                  <input
                    id={`deadline-${type}`}
                    type="datetime-local"
                    value={toLocalInputValue(deadlines[type])}
                    disabled={!canEditDeadlines}
                    onChange={(event) =>
                      setDeadlines((prev) => ({
                        ...prev,
                        [type]: event.target.value ? new Date(event.target.value).toISOString() : null,
                      }))
                    }
                    className="mt-1 w-full rounded-md border border-surface-border px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none disabled:bg-surface-subtle disabled:text-ink-muted"
                  />
                </div>
              ))}

              {deadlinesError && <p className="text-sm text-danger">{deadlinesError}</p>}
              {deadlinesSuccess && <p className="text-sm text-success">Deadlines updated successfully.</p>}

              {canEditDeadlines && (
                <button
                  type="submit"
                  disabled={savingDeadlines}
                  className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-primary/90 disabled:opacity-60"
                >
                  {savingDeadlines ? "Saving..." : "Save Deadlines"}
                </button>
              )}
            </form>
          </section>
        </div>
      </main>
    </div>
  );
}

export default SettingsPage;
