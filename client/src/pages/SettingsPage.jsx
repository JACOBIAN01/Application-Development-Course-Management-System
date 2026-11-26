import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  getSettings,
  updateSyncFrequency,
  syncNow,
  syncTeams,
  getMajorProjectPendingGroups,
  getCampusDeadlines,
  updateCampusDeadlines,
  getMajorProjectConfigTable,
  updateMajorProjectConfig,
  getGoogleSheetsDirectory,
  getCapstoneRubrics,
  addCapstoneRubricComponent,
  removeCapstoneRubricComponent,
  syncCapstoneMarks,
} from "../api/settings";
import { useAuth } from "../context/AuthContext";
import AdminShell from "../components/AdminShell";
import { Segmented, SwapPresence } from "../components/VivaMotion";
import DotsLoader from "../components/DotsLoader";
import { ROLES } from "../constants/roles";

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

// "Sync Now" starts a sweep in the background (server responds before the
// sweep finishes - see syncScheduler.startSyncSweepInBackground) and the
// client polls lastSweep until it reflects that run. 5s x 120 attempts
// (~10 minutes) comfortably covers a full forced sweep across every
// project with a submitted repository.
const SYNC_POLL_INTERVAL_MS = 5000;
const SYNC_POLL_MAX_ATTEMPTS = 120;

const TABS = [
  { id: "sync", label: "Commit Synchronization" },
  { id: "deadlines", label: "Deadlines" },
  { id: "major-project", label: "Major Project Teams" },
  { id: "capstone-rubrics", label: "Capstone Rubrics" },
  { id: "sheets", label: "Google Sheets" },
];

// datetime-local inputs work in the browser's local time and expect
// "YYYY-MM-DDTHH:mm" with no timezone suffix.
function toLocalInputValue(isoString) {
  if (!isoString) return "";
  const date = new Date(isoString);
  const offsetMs = date.getTimezoneOffset() * 60 * 1000;
  return new Date(date.getTime() - offsetMs).toISOString().slice(0, 16);
}

// One rubric list per (subject, optional DE stack) - encapsulates its own
// load/add/remove state so the 5 sections below (ASD, ISD, DE x 3 stacks)
// don't need 5x copy-pasted state in SettingsPage itself.
function CapstoneRubricEditor({ subject, deStack, title, description, canEdit }) {
  const [rubric, setRubric] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [newLabel, setNewLabel] = useState("");
  const [newMaxMarks, setNewMaxMarks] = useState("");
  const [adding, setAdding] = useState(false);
  const [actionError, setActionError] = useState(null);
  const [removingKey, setRemovingKey] = useState(null);

  function load() {
    return getCapstoneRubrics()
      .then((data) => {
        const list = subject === "de" ? data.rubrics.de?.[deStack] : data.rubrics[subject];
        setRubric(list || []);
      })
      .catch((err) => setLoadError(err.message));
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subject, deStack]);

  async function handleAdd(event) {
    event.preventDefault();
    setAdding(true);
    setActionError(null);
    try {
      await addCapstoneRubricComponent({
        subject,
        deStack,
        label: newLabel.trim(),
        maxMarks: newMaxMarks === "" ? null : Number(newMaxMarks),
      });
      setNewLabel("");
      setNewMaxMarks("");
      await load();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setAdding(false);
    }
  }

  async function handleRemove(key) {
    setRemovingKey(key);
    setActionError(null);
    try {
      await removeCapstoneRubricComponent(subject, key, deStack);
      await load();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setRemovingKey(null);
    }
  }

  const fieldId = `${subject}-${deStack || "flat"}`;

  return (
    <section className="mt-6 rounded-2xl border border-surface-border/70 bg-white p-6 shadow-card">
      <h2 className="text-[15px] font-semibold tracking-tight text-ink">{title}</h2>
      {description && <p className="mt-1 text-xs text-ink-muted">{description}</p>}

      {loadError && <p className="mt-3 rounded-xl bg-danger/5 px-3 py-2 text-sm text-danger">Unable to load the rubric. Please try again.</p>}
      {!loadError && !rubric && <p className="mt-3 text-sm text-ink-muted">Loading rubric...</p>}
      {rubric && rubric.length === 0 && (
        <p className="mt-3 text-sm text-ink-muted">No rubric components configured yet.</p>
      )}

      {rubric && rubric.length > 0 && (
        <ul className="mt-3 divide-y divide-surface-border/60 overflow-hidden rounded-xl border border-surface-border/70">
          {rubric.map((component) => (
            <li key={component.key} className="flex items-center justify-between gap-3 p-3 text-sm">
              <span className="text-ink">
                {component.label}
                {component.maxMarks !== null && (
                  <span className="text-ink-muted"> (out of {component.maxMarks})</span>
                )}
              </span>
              {canEdit && (
                <button
                  onClick={() => handleRemove(component.key)}
                  disabled={removingKey === component.key}
                  className="shrink-0 text-xs font-medium text-danger hover:underline disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {removingKey === component.key ? "Removing..." : "Remove"}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {actionError && <p className="mt-3 rounded-xl bg-danger/5 px-3 py-2 text-sm text-danger">{actionError}</p>}

      {canEdit && (
        <form onSubmit={handleAdd} className="mt-4 flex flex-wrap items-end gap-3">
          <div>
            <label htmlFor={`rubric-label-${fieldId}`} className="block text-xs font-medium text-ink">
              Component label
            </label>
            <input
              id={`rubric-label-${fieldId}`}
              type="text"
              required
              value={newLabel}
              onChange={(event) => setNewLabel(event.target.value)}
              className="mt-1 rounded-lg border border-surface-border bg-white px-2.5 py-1.5 text-sm text-ink outline-none transition-shadow focus:border-accent focus:ring-4 focus:ring-accent/10"
            />
          </div>
          <div>
            <label htmlFor={`rubric-max-${fieldId}`} className="block text-xs font-medium text-ink">
              Max marks
            </label>
            <input
              id={`rubric-max-${fieldId}`}
              type="number"
              value={newMaxMarks}
              onChange={(event) => setNewMaxMarks(event.target.value)}
              className="mt-1 w-24 rounded-lg border border-surface-border bg-white px-2.5 py-1.5 text-sm text-ink outline-none transition-shadow focus:border-accent focus:ring-4 focus:ring-accent/10"
            />
          </div>
          <button
            type="submit"
            disabled={adding || !newLabel.trim()}
            className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-accent disabled:cursor-not-allowed disabled:opacity-40"
          >
            {adding ? "Adding..." : "Add Component"}
          </button>
        </form>
      )}
    </section>
  );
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
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [availableFrequencies, setAvailableFrequencies] = useState(null);
  const [selected, setSelected] = useState("");
  const [lastSweep, setLastSweep] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(null);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState(null);
  const [syncNotice, setSyncNotice] = useState(null);
  const syncPollCancelledRef = useRef(false);
  const syncPollTimerRef = useRef(null);
  const [campusRows, setCampusRows] = useState(null);
  const [campusLoadError, setCampusLoadError] = useState(null);
  const [savingCampusDeadlines, setSavingCampusDeadlines] = useState(false);
  const [campusSaveError, setCampusSaveError] = useState(null);
  const [campusSaveSuccess, setCampusSaveSuccess] = useState(false);
  const [teamConfigRows, setTeamConfigRows] = useState(null);
  const [teamConfigLoadError, setTeamConfigLoadError] = useState(null);
  const [savingTeamConfig, setSavingTeamConfig] = useState(false);
  const [teamConfigSaveError, setTeamConfigSaveError] = useState(null);
  const [teamConfigSaveSuccess, setTeamConfigSaveSuccess] = useState(false);
  const [lastTeamSync, setLastTeamSync] = useState(null);
  const [syncingTeams, setSyncingTeams] = useState(false);
  const [teamSyncError, setTeamSyncError] = useState(null);
  const [teamSyncNotice, setTeamSyncNotice] = useState(null);
  const [pendingGroups, setPendingGroups] = useState(null);
  const [pendingGroupsLoadError, setPendingGroupsLoadError] = useState(null);
  const [capstoneSyncSummary, setCapstoneSyncSummary] = useState(null);
  const [syncingCapstoneMarks, setSyncingCapstoneMarks] = useState(false);
  const [capstoneSyncError, setCapstoneSyncError] = useState(null);
  const [sheetsDirectory, setSheetsDirectory] = useState(null);
  const [sheetsLoadError, setSheetsLoadError] = useState(null);

  useEffect(() => {
    getSettings()
      .then((data) => {
        setAvailableFrequencies(data.availableFrequencies);
        setSelected(data.settings.syncFrequency);
        setLastSweep(data.settings.lastSweep);
        setLastTeamSync(data.settings.lastTeamSync);
      })
      .catch((err) => setLoadError(err.message));
    loadCampusDeadlines();
    loadTeamConfig();
    loadPendingGroups();
    loadSheetsDirectory();

    return () => {
      syncPollCancelledRef.current = true;
      if (syncPollTimerRef.current) {
        clearTimeout(syncPollTimerRef.current);
      }
    };
  }, []);

  function loadCampusDeadlines() {
    return getCampusDeadlines()
      .then((data) => setCampusRows(data.campusDeadlines))
      .catch((err) => setCampusLoadError(err.message));
  }

  function loadTeamConfig() {
    return getMajorProjectConfigTable()
      .then((data) => setTeamConfigRows(data.majorProjectConfig))
      .catch((err) => setTeamConfigLoadError(err.message));
  }

  function loadPendingGroups() {
    return getMajorProjectPendingGroups()
      .then((data) => setPendingGroups(data.pendingGroups))
      .catch((err) => setPendingGroupsLoadError(err.message));
  }

  function loadSheetsDirectory() {
    return getGoogleSheetsDirectory()
      .then((data) => setSheetsDirectory(data.sheets))
      .catch((err) => setSheetsLoadError(err.message));
  }

  const canEditFrequency = user?.role === ROLES.ADMIN;
  const canEditDeadlines = user?.role === ROLES.ADMIN;

  const requestedTab = searchParams.get("tab");
  const activeTab = TABS.some((tab) => tab.id === requestedTab) ? requestedTab : "sync";

  function setActiveTab(tabId) {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set("tab", tabId);
        return next;
      },
      { replace: true }
    );
  }

  function updateCampusRowField(campusId, type, value) {
    setCampusRows((prev) =>
      prev.map((row) =>
        row.campusId === campusId ? { ...row, deadlines: { ...row.deadlines, [type]: value } } : row
      )
    );
  }

  async function handleSaveCampusDeadlines(event) {
    event.preventDefault();
    setSavingCampusDeadlines(true);
    setCampusSaveError(null);
    setCampusSaveSuccess(false);

    const results = await Promise.allSettled(
      campusRows.map((row) => updateCampusDeadlines(row.campusId, row.deadlines))
    );
    const failures = results
      .map((result, index) => ({ result, row: campusRows[index] }))
      .filter(({ result }) => result.status === "rejected");

    // Resync from what's actually persisted rather than trusting local
    // state - a partial failure must not silently discard the rows that
    // did succeed.
    await loadCampusDeadlines();

    if (failures.length > 0) {
      setCampusSaveError(
        `Failed to save: ${failures.map(({ row, result }) => `${row.campusName} (${result.reason.message})`).join(", ")}`
      );
    } else {
      setCampusSaveSuccess(true);
    }
    setSavingCampusDeadlines(false);
  }

  function updateTeamConfigRowField(campusId, field, value) {
    setTeamConfigRows((prev) =>
      prev.map((row) => (row.campusId === campusId ? { ...row, [field]: value } : row))
    );
  }

  async function handleSaveTeamConfig(event) {
    event.preventDefault();
    setSavingTeamConfig(true);
    setTeamConfigSaveError(null);
    setTeamConfigSaveSuccess(false);

    const results = await Promise.allSettled(
      teamConfigRows.map((row) =>
        updateMajorProjectConfig(row.campusId, {
          mode: row.mode,
          teamSize: row.teamSize,
          minTeamSize: row.minTeamSize,
          maxTeamSize: row.maxTeamSize,
        })
      )
    );
    const failures = results
      .map((result, index) => ({ result, row: teamConfigRows[index] }))
      .filter(({ result }) => result.status === "rejected");

    await loadTeamConfig();

    if (failures.length > 0) {
      setTeamConfigSaveError(
        `Failed to save: ${failures.map(({ row, result }) => `${row.campusName} (${result.reason.message})`).join(", ")}`
      );
    } else {
      setTeamConfigSaveSuccess(true);
    }
    setSavingTeamConfig(false);
  }

  async function handleSyncTeams() {
    setSyncingTeams(true);
    setTeamSyncError(null);
    setTeamSyncNotice(null);
    try {
      const data = await syncTeams();
      setLastTeamSync(data.summary);
      await loadPendingGroups();
    } catch (err) {
      // A full sync can outlast the proxy in front of the API, which then
      // drops the request (502/504) while the sync keeps running and still
      // saves its summary - so this isn't a real failure.
      if ([502, 503, 504].includes(err.status) && !err.hasServerMessage) {
        setTeamSyncNotice(
          "Team sync is taking longer than usual and is still running. Wait a minute, then reload this page to see the result."
        );
      } else {
        setTeamSyncError(err.message);
      }
    } finally {
      setSyncingTeams(false);
    }
  }

  async function handleSyncCapstoneMarks() {
    setSyncingCapstoneMarks(true);
    setCapstoneSyncError(null);
    try {
      const data = await syncCapstoneMarks();
      setCapstoneSyncSummary(data.summary);
    } catch (err) {
      setCapstoneSyncError(err.message);
    } finally {
      setSyncingCapstoneMarks(false);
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

  // Polls lastSweep until it reflects the sweep started at `triggeredAt`
  // (ranAt advances past it), rather than a fixed delay - a forced sweep's
  // duration scales with how many projects have a submitted repository,
  // so there's no single wait time that's both prompt and reliable.
  function pollForSweepCompletion(triggeredAt, attempt = 0) {
    syncPollTimerRef.current = setTimeout(async () => {
      if (syncPollCancelledRef.current) {
        return;
      }
      try {
        const data = await getSettings();
        const ranAt = data.settings.lastSweep?.ranAt ? new Date(data.settings.lastSweep.ranAt).getTime() : 0;
        if (ranAt >= triggeredAt) {
          setLastSweep(data.settings.lastSweep);
          setSyncing(false);
          return;
        }
      } catch {
        // Transient load failure while polling - keep trying rather than
        // surfacing an error for what's likely a momentary network blip.
      }

      if (syncPollCancelledRef.current) {
        return;
      }
      if (attempt + 1 >= SYNC_POLL_MAX_ATTEMPTS) {
        setSyncing(false);
        setSyncNotice("Sync is still running in the background. Refresh this page in a few minutes to see the result.");
        return;
      }
      pollForSweepCompletion(triggeredAt, attempt + 1);
    }, SYNC_POLL_INTERVAL_MS);
  }

  async function handleSyncNow() {
    setSyncing(true);
    setSyncError(null);
    setSyncNotice(null);
    try {
      const triggeredAt = Date.now();
      const data = await syncNow();
      setLastSweep(data.settings.lastSweep);
      pollForSweepCompletion(triggeredAt);
    } catch (err) {
      setSyncError(err.message);
      setSyncing(false);
    }
  }

  return (
    <AdminShell
      width="lg"
      title="Config"
      subtitle="Platform-wide configuration: commit synchronization, project submission deadlines, and Major Project mode."
    >
        <div className="overflow-x-auto">
          <Segmented options={TABS.map((tab) => ({ value: tab.id, label: tab.label }))} value={activeTab} onChange={setActiveTab} ariaLabel="Config sections" size="sm" />
        </div>

        <SwapPresence swapKey={activeTab}>
        {activeTab === "sync" && (
          <section className="mt-6 max-w-xl rounded-2xl border border-surface-border/70 bg-white p-6 shadow-card">
            <h2 className="text-[15px] font-semibold tracking-tight text-ink">Commit Synchronization</h2>
            {loadError && (
              <p className="mt-2 text-sm text-danger">Unable to load settings. Please try again.</p>
            )}
            {!loadError && !availableFrequencies && (
              <p className="mt-2 text-sm text-ink-muted">Loading settings...</p>
            )}

            {availableFrequencies && (
              <>
                <div className="mt-3 rounded-xl bg-surface-subtle p-3">
                  <p className="text-xs font-medium uppercase tracking-wider text-ink-muted">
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
                      className="mt-2 block w-full rounded-lg border border-surface-border bg-white px-3 py-2 text-sm text-ink outline-none transition-shadow focus:border-accent focus:ring-4 focus:ring-accent/10"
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

                    {saveError && <p className="mt-3 rounded-xl bg-danger/5 px-3 py-2 text-sm text-danger">{saveError}</p>}
                    {saveSuccess && (
                      <p className="mt-3 rounded-xl bg-success/[0.07] px-3 py-2 text-sm text-success">Sync frequency updated successfully.</p>
                    )}

                    <button
                      type="submit"
                      disabled={saving}
                      className="mt-4 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-accent disabled:cursor-not-allowed disabled:opacity-40"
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

                  {syncError && <p className="mt-3 rounded-xl bg-danger/5 px-3 py-2 text-sm text-danger">{syncError}</p>}
                  {syncNotice && <p className="mt-3 text-sm text-ink-muted">{syncNotice}</p>}

                  <button
                    type="button"
                    onClick={handleSyncNow}
                    disabled={syncing}
                    className="mt-3 rounded-lg px-4 py-2 text-sm font-medium text-ink ring-1 ring-inset ring-surface-border transition-colors hover:bg-surface-subtle hover:text-accent disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {syncing ? "Syncing..." : "Sync Now"}
                  </button>
                  {syncing && (
                    <p className="mt-2 text-xs text-ink-muted">
                      Synchronizing every project with a submitted repository. This can take a few
                      minutes for the full project list - status below will update automatically.
                    </p>
                  )}
                </div>
              </>
            )}
          </section>
        )}

        {activeTab === "deadlines" && (
          <section className="mt-6 rounded-2xl border border-surface-border/70 bg-white p-6 shadow-card">
            <h2 className="text-[15px] font-semibold tracking-tight text-ink">Per-Campus Deadlines</h2>
            <p className="mt-1 text-xs text-ink-muted">
              Submission deadlines are set per campus. Leave a cell blank for that project type to
              show no deadline for that campus.
            </p>

            {campusLoadError && (
              <p className="mt-3 rounded-xl bg-danger/5 px-3 py-2 text-sm text-danger">Unable to load campus deadlines. Please try again.</p>
            )}
            {!campusLoadError && !campusRows && (
              <p className="mt-3 text-sm text-ink-muted">Loading campus deadlines...</p>
            )}
            {campusRows && campusRows.length === 0 && (
              <p className="mt-3 text-sm text-ink-muted">No campuses configured yet.</p>
            )}

            {campusRows && campusRows.length > 0 && (
              <form onSubmit={handleSaveCampusDeadlines} className="mt-4">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[720px] border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-surface-border/70 text-left text-[11px] font-medium uppercase tracking-wider text-ink-muted">
                        <th className="py-2 pr-3">Campus</th>
                        {PROJECT_TYPES.map((type) => (
                          <th key={type} className="py-2 px-3 font-semibold">
                            {type}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {campusRows.map((row) => (
                        <tr key={row.campusId} className="border-b border-surface-border/60 transition-colors last:border-0 hover:bg-surface-subtle/60">
                          <td className="py-2 pr-3 align-top">
                            <span className="font-medium text-ink">{row.campusName}</span>
                            {!row.isActive && (
                              <span className="ml-2 inline-flex items-center rounded-full bg-surface-light px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-ink-muted">
                                Inactive
                              </span>
                            )}
                          </td>
                          {PROJECT_TYPES.map((type) => (
                            <td key={type} className="py-2 px-3 align-top">
                              <input
                                type="datetime-local"
                                value={toLocalInputValue(row.deadlines[type])}
                                disabled={!canEditDeadlines}
                                onChange={(event) =>
                                  updateCampusRowField(
                                    row.campusId,
                                    type,
                                    event.target.value ? new Date(event.target.value).toISOString() : null
                                  )
                                }
                                className="w-full rounded-lg border border-surface-border bg-white px-2.5 py-1.5 text-sm text-ink outline-none transition-shadow focus:border-accent focus:ring-4 focus:ring-accent/10 disabled:bg-surface-subtle disabled:text-ink-muted"
                              />
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {campusSaveError && <p className="mt-3 rounded-xl bg-danger/5 px-3 py-2 text-sm text-danger">{campusSaveError}</p>}
                {campusSaveSuccess && (
                  <p className="mt-3 rounded-xl bg-success/[0.07] px-3 py-2 text-sm text-success">Campus deadlines updated successfully.</p>
                )}

                {canEditDeadlines && (
                  <button
                    type="submit"
                    disabled={savingCampusDeadlines}
                    className="mt-4 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-accent disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {savingCampusDeadlines ? "Saving..." : "Save All"}
                  </button>
                )}
              </form>
            )}
          </section>
        )}

        {activeTab === "major-project" && (
          <>
            <section className="mt-6 rounded-2xl border border-surface-border/70 bg-white p-6 shadow-card">
              <h2 className="text-[15px] font-semibold tracking-tight text-ink">Major Project Mode</h2>
              <p className="mt-1 text-xs text-ink-muted">
                Whether Major Project is submitted individually or as a staff-formed team, per
                campus. Leave Mode blank to use the Individual default. Team Size is the actual
                number of members a team is formed with (defaults to 3, and can't exceed 3 - the
                Group Project MasterSheet has 3 member columns). Min/Max are simple bounds you can
                set alongside it. Team membership itself is never set here - see "Sync Teams"
                below.
              </p>

              {teamConfigLoadError && (
                <p className="mt-3 rounded-xl bg-danger/5 px-3 py-2 text-sm text-danger">
                  Unable to load Major Project configuration. Please try again.
                </p>
              )}
              {!teamConfigLoadError && !teamConfigRows && (
                <p className="mt-3 text-sm text-ink-muted">Loading Major Project configuration...</p>
              )}
              {teamConfigRows && teamConfigRows.length === 0 && (
                <p className="mt-3 text-sm text-ink-muted">No campuses configured yet.</p>
              )}

              {teamConfigRows && teamConfigRows.length > 0 && (
                <form onSubmit={handleSaveTeamConfig} className="mt-4">
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[640px] border-collapse text-sm">
                      <thead>
                        <tr className="border-b border-surface-border/70 text-left text-[11px] font-medium uppercase tracking-wider text-ink-muted">
                          <th className="py-2 pr-3">Campus</th>
                          <th className="py-2 px-3 font-semibold">Mode</th>
                          <th className="py-2 px-3 font-semibold">Team Size</th>
                          <th className="py-2 px-3 font-semibold">Min</th>
                          <th className="py-2 px-3 font-semibold">Max</th>
                        </tr>
                      </thead>
                      <tbody>
                        {teamConfigRows.map((row) => (
                          <tr key={row.campusId} className="border-b border-surface-border/60 transition-colors last:border-0 hover:bg-surface-subtle/60">
                            <td className="py-2 pr-3 align-top">
                              <span className="font-medium text-ink">{row.campusName}</span>
                              {!row.isActive && (
                                <span className="ml-2 inline-flex items-center rounded-full bg-surface-light px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-ink-muted">
                                  Inactive
                                </span>
                              )}
                            </td>
                            <td className="py-2 px-3 align-top">
                              <select
                                value={row.mode ?? ""}
                                disabled={!canEditDeadlines}
                                onChange={(event) =>
                                  updateTeamConfigRowField(row.campusId, "mode", event.target.value || null)
                                }
                                className="w-full rounded-lg border border-surface-border bg-white px-2.5 py-1.5 text-sm text-ink outline-none transition-shadow focus:border-accent focus:ring-4 focus:ring-accent/10 disabled:bg-surface-subtle disabled:text-ink-muted"
                              >
                                <option value="">Default (Individual)</option>
                                <option value="individual">Individual</option>
                                <option value="group">Group</option>
                              </select>
                            </td>
                            <td className="py-2 px-3 align-top">
                              <input
                                type="number"
                                min={1}
                                max={3}
                                value={row.teamSize ?? ""}
                                disabled={!canEditDeadlines}
                                onChange={(event) =>
                                  updateTeamConfigRowField(
                                    row.campusId,
                                    "teamSize",
                                    event.target.value ? Number(event.target.value) : null
                                  )
                                }
                                placeholder="3"
                                className="w-20 rounded-lg border border-surface-border bg-white px-2.5 py-1.5 text-sm text-ink outline-none transition-shadow focus:border-accent focus:ring-4 focus:ring-accent/10 disabled:bg-surface-subtle disabled:text-ink-muted"
                              />
                            </td>
                            <td className="py-2 px-3 align-top">
                              <input
                                type="number"
                                min={1}
                                max={3}
                                value={row.minTeamSize ?? ""}
                                disabled={!canEditDeadlines}
                                onChange={(event) =>
                                  updateTeamConfigRowField(
                                    row.campusId,
                                    "minTeamSize",
                                    event.target.value ? Number(event.target.value) : null
                                  )
                                }
                                className="w-20 rounded-lg border border-surface-border bg-white px-2.5 py-1.5 text-sm text-ink outline-none transition-shadow focus:border-accent focus:ring-4 focus:ring-accent/10 disabled:bg-surface-subtle disabled:text-ink-muted"
                              />
                            </td>
                            <td className="py-2 px-3 align-top">
                              <input
                                type="number"
                                min={1}
                                max={3}
                                value={row.maxTeamSize ?? ""}
                                disabled={!canEditDeadlines}
                                onChange={(event) =>
                                  updateTeamConfigRowField(
                                    row.campusId,
                                    "maxTeamSize",
                                    event.target.value ? Number(event.target.value) : null
                                  )
                                }
                                className="w-20 rounded-lg border border-surface-border bg-white px-2.5 py-1.5 text-sm text-ink outline-none transition-shadow focus:border-accent focus:ring-4 focus:ring-accent/10 disabled:bg-surface-subtle disabled:text-ink-muted"
                              />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {teamConfigSaveError && <p className="mt-3 rounded-xl bg-danger/5 px-3 py-2 text-sm text-danger">{teamConfigSaveError}</p>}
                  {teamConfigSaveSuccess && (
                    <p className="mt-3 rounded-xl bg-success/[0.07] px-3 py-2 text-sm text-success">Major Project configuration updated successfully.</p>
                  )}

                  {canEditDeadlines && (
                    <button
                      type="submit"
                      disabled={savingTeamConfig}
                      className="mt-4 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-accent disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      {savingTeamConfig ? "Saving..." : "Save All"}
                    </button>
                  )}
                </form>
              )}
            </section>

            <section className="mt-6 rounded-2xl border border-surface-border/70 bg-white p-6 shadow-card">
              <h2 className="text-[15px] font-semibold tracking-tight text-ink">Sync Teams from Sheet</h2>
              <p className="mt-1 text-xs text-ink-muted">
                Team membership, GitHub-account corrections, and marks are pulled from the Group
                Project MasterSheet on demand - run this after updating the sheet. Manual only, no
                automatic polling.
              </p>

              <p className="mt-3 text-xs text-ink-muted">
                {lastTeamSync?.ranAt
                  ? `Last run ${new Date(lastTeamSync.ranAt).toLocaleString()} · ${lastTeamSync.rowsProcessed} row(s) processed, ${lastTeamSync.teamsCreated} created, ${lastTeamSync.teamsUpdated} updated${lastTeamSync.errors?.length ? `, ${lastTeamSync.errors.length} error(s)` : ""}.`
                  : "Never run yet."}
              </p>

              {lastTeamSync?.errors?.length > 0 && (
                <div className="mt-2 max-h-80 overflow-y-auto rounded-xl bg-danger/5">
                  <table className="w-full table-fixed text-left text-xs">
                    <thead className="sticky top-0 border-b border-danger/30 bg-surface-subtle uppercase tracking-wide text-danger">
                      <tr>
                        <th className="w-[12%] px-3 py-2 font-medium">Row</th>
                        <th className="w-[23%] px-3 py-2 font-medium">Group</th>
                        <th className="w-[65%] px-3 py-2 font-medium">Message</th>
                      </tr>
                    </thead>
                    <tbody>
                      {lastTeamSync.errors.map((rowError) => (
                        <tr
                          key={`${rowError.row}-${rowError.groupName}`}
                          className="border-b border-danger/20 text-danger last:border-0"
                        >
                          <td className="px-3 py-2">{rowError.row}</td>
                          <td className="break-words px-3 py-2">{rowError.groupName}</td>
                          <td className="break-words px-3 py-2">{rowError.message}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {teamSyncError && <p className="mt-3 rounded-xl bg-danger/5 px-3 py-2 text-sm text-danger">{teamSyncError}</p>}
              {teamSyncNotice && (
                <p role="status" className="mt-3 rounded-xl bg-accent/5 px-3 py-2 text-sm text-ink">
                  {teamSyncNotice}
                </p>
              )}

              {canEditDeadlines && (
                <button
                  type="button"
                  onClick={handleSyncTeams}
                  disabled={syncingTeams}
                  aria-label={syncingTeams ? "Syncing teams" : undefined}
                  className="mt-3 rounded-lg px-4 py-2 text-sm font-medium text-ink ring-1 ring-inset ring-surface-border transition-colors hover:bg-surface-subtle hover:text-accent disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {syncingTeams ? <DotsLoader /> : "Sync Teams"}
                </button>
              )}
            </section>

            <section className="mt-6 rounded-2xl border border-surface-border/70 bg-white p-6 shadow-card">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-[15px] font-semibold tracking-tight text-ink">Pending Groups</h2>
                  <p className="mt-1 text-xs text-ink-muted">
                    Groups listed in the sheet that don't have a team yet, and which members are
                    still unregistered.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setPendingGroupsLoadError(null);
                    loadPendingGroups();
                  }}
                  className="shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium text-ink ring-1 ring-inset ring-surface-border transition-colors hover:bg-surface-subtle hover:text-accent"
                >
                  Refresh
                </button>
              </div>

              {pendingGroupsLoadError && <p className="mt-3 rounded-xl bg-danger/5 px-3 py-2 text-sm text-danger">{pendingGroupsLoadError}</p>}
              {!pendingGroupsLoadError && !pendingGroups && (
                <DotsLoader label="Loading pending groups..." className="mt-3" />
              )}
              {pendingGroups && pendingGroups.length === 0 && (
                <p className="mt-3 text-sm text-ink-muted">No pending groups - every sheet-listed group has a team.</p>
              )}

              {pendingGroups && pendingGroups.length > 0 && (
                <div className="mt-3 max-h-96 overflow-y-auto pr-1">
                  <ul className="space-y-3">
                    {pendingGroups.map((group) => (
                      <li key={group.groupName} className="rounded-xl border border-surface-border/70 p-3">
                        <p className="text-sm font-medium text-ink">{group.groupName}</p>
                        <ul className="mt-1 space-y-1">
                          {group.members.map((member) => (
                            <li
                              key={member.urn}
                              className="flex items-center justify-between gap-2 text-xs text-ink-muted"
                            >
                              <span>{member.name}</span>
                              <span className={member.registered ? "text-success" : "text-ink-muted"}>
                                {member.registered ? "Registered" : "Not registered yet"}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>

          </>
        )}

        {activeTab === "capstone-rubrics" && (
          <>
            <section className="mt-6 rounded-2xl border border-surface-border/70 bg-white p-6 shadow-card">
              <h2 className="text-[15px] font-semibold tracking-tight text-ink">Sync Capstone Marks from Sheet</h2>
              <p className="mt-1 text-xs text-ink-muted">
                Pulls whatever a teacher typed directly into the ASD, ISD (Major Project) and DE sheet tabs back into
                the app - non-blank cells only overwrite, a blank cell never erases an
                already-saved value. Manual only, no automatic polling.
              </p>

              {capstoneSyncSummary && (
                <p className="mt-3 text-xs text-ink-muted">
                  Last run: {capstoneSyncSummary.rowsProcessed} row(s) processed
                  {capstoneSyncSummary.errors?.length ? `, ${capstoneSyncSummary.errors.length} error(s)` : ""}.
                </p>
              )}
              {capstoneSyncSummary?.errors?.length > 0 && (
                <ul className="mt-2 space-y-1 rounded-xl bg-danger/5 p-3 text-xs text-danger">
                  {capstoneSyncSummary.errors.map((rowError, index) => (
                    <li key={`${rowError.tab}-${rowError.urn}-${index}`}>
                      {rowError.tab} ({rowError.urn}): {rowError.message}
                    </li>
                  ))}
                </ul>
              )}

              {capstoneSyncError && <p className="mt-3 rounded-xl bg-danger/5 px-3 py-2 text-sm text-danger">{capstoneSyncError}</p>}

              {canEditDeadlines && (
                <button
                  type="button"
                  onClick={handleSyncCapstoneMarks}
                  disabled={syncingCapstoneMarks}
                  className="mt-3 rounded-lg px-4 py-2 text-sm font-medium text-ink ring-1 ring-inset ring-surface-border transition-colors hover:bg-surface-subtle hover:text-accent disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {syncingCapstoneMarks ? "Syncing..." : "Sync Capstone Marks"}
                </button>
              )}
            </section>

            <CapstoneRubricEditor
              subject="asd"
              title="ASD Rubric"
              description="Marking components for the Advanced Software Development subject."
              canEdit={canEditDeadlines}
            />
            <CapstoneRubricEditor
              subject="isd"
              title="Major Project Rubric"
              description="Marking components for the group Major Project (the ISD tab in the sheet)."
              canEdit={canEditDeadlines}
            />
            <CapstoneRubricEditor
              subject="de"
              deStack="rdbms"
              title="DE Rubric — RDBMS"
              description="Applies when a student's project uses a relational database."
              canEdit={canEditDeadlines}
            />
            <CapstoneRubricEditor
              subject="de"
              deStack="orm"
              title="DE Rubric — ORM"
              description="Applies when a student's project accesses its database through an ORM/ODM."
              canEdit={canEditDeadlines}
            />
            <CapstoneRubricEditor
              subject="de"
              deStack="mongodb"
              title="DE Rubric — MongoDB"
              description="Applies when a student's project uses MongoDB."
              canEdit={canEditDeadlines}
            />
          </>
        )}

        {activeTab === "sheets" && (
          <section className="mt-6 rounded-2xl border border-surface-border/70 bg-white p-6 shadow-card">
            <h2 className="text-[15px] font-semibold tracking-tight text-ink">Google Sheets</h2>
            <p className="mt-1 text-xs text-ink-muted">
              Every Google Sheet the app currently integrates with, in one place.
            </p>

            {sheetsLoadError && (
              <p className="mt-3 rounded-xl bg-danger/5 px-3 py-2 text-sm text-danger">Unable to load the sheets directory. Please try again.</p>
            )}
            {!sheetsLoadError && !sheetsDirectory && (
              <p className="mt-3 text-sm text-ink-muted">Loading sheets...</p>
            )}
            {sheetsDirectory && sheetsDirectory.length === 0 && (
              <p className="mt-3 text-sm text-ink-muted">No Google Sheets are configured yet.</p>
            )}

            {sheetsDirectory && sheetsDirectory.length > 0 && (
              <table className="mt-3 w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b border-surface-border/70 text-left text-[11px] font-medium uppercase tracking-wider text-ink-muted">
                    <th className="py-2 pr-3">Name</th>
                    <th className="py-2 pl-3">Link</th>
                  </tr>
                </thead>
                <tbody>
                  {sheetsDirectory.map((sheet) => (
                    <tr key={sheet.name} className="border-b border-surface-border/60 transition-colors last:border-0 hover:bg-surface-subtle/60">
                      <td className="py-2 pr-3 align-top text-ink">{sheet.name}</td>
                      <td className="py-2 pl-3 align-top">
                        <a
                          href={sheet.url}
                          target="_blank"
                          rel="noreferrer"
                          className="text-sm font-medium text-accent hover:underline"
                        >
                          Open ↗
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        )}
        </SwapPresence>
    </AdminShell>
  );
}

export default SettingsPage;
