import { useEffect, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { getSettings, updateSyncFrequency } from "../api/settings";
import { useAuth } from "../context/AuthContext";

const FREQUENCY_LABELS = {
  once_per_week: "Once per week",
  twice_per_week: "Twice per week",
  three_times_per_week: "Three times per week",
};

function SettingsPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [availableFrequencies, setAvailableFrequencies] = useState(null);
  const [selected, setSelected] = useState("");
  const [loadError, setLoadError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(null);
  const [saveSuccess, setSaveSuccess] = useState(false);

  useEffect(() => {
    getSettings()
      .then((data) => {
        setAvailableFrequencies(data.availableFrequencies);
        setSelected(data.settings.syncFrequency);
      })
      .catch((err) => setLoadError(err.message));
  }, []);

  if (user && user.role !== "admin") {
    return <Navigate to="/" replace />;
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

  return (
    <div className="min-h-screen bg-surface-subtle">
      <header className="border-b border-surface-border bg-white">
        <div className="mx-auto max-w-5xl px-6 py-4">
          <button
            onClick={() => navigate(-1)}
            className="text-sm font-medium text-accent hover:underline"
          >
            ← Back
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-6 py-8">
        <h1 className="text-lg font-semibold text-ink">Sync Settings</h1>
        <p className="mt-1 text-sm text-ink-muted">
          Controls how often the platform checks submitted repositories for new commits.
        </p>

        <section className="mt-6 rounded-md border border-surface-border bg-white p-5">
          {loadError && (
            <p className="text-sm text-danger">Unable to load settings. Please try again.</p>
          )}
          {!loadError && !availableFrequencies && (
            <p className="text-sm text-ink-muted">Loading settings...</p>
          )}

          {availableFrequencies && (
            <form onSubmit={handleSave}>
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
        </section>
      </main>
    </div>
  );
}

export default SettingsPage;
