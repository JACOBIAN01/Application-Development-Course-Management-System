import { useEffect, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { listCampuses, createCampus, updateCampus, activateCampus, deactivateCampus } from "../api/campuses";
import AppHeader from "../components/AppHeader";
import CampusModal from "../components/CampusModal";

function CampusListPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [campuses, setCampuses] = useState(null);
  const [error, setError] = useState(null);
  const [editingCampus, setEditingCampus] = useState(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [togglingId, setTogglingId] = useState(null);

  useEffect(() => {
    listCampuses()
      .then((data) => setCampuses(data.campuses))
      .catch((err) => setError(err.message));
  }, []);

  if (user && user.role !== "admin") {
    return <Navigate to="/" replace />;
  }

  async function handleSave({ name, emailDomain }) {
    if (editingCampus) {
      const { campus } = await updateCampus(editingCampus.id, name, emailDomain);
      setCampuses((prev) => prev.map((c) => (c.id === campus.id ? campus : c)));
      setEditingCampus(null);
    } else {
      const { campus } = await createCampus(name, emailDomain);
      setCampuses((prev) => [...prev, campus].sort((a, b) => a.name.localeCompare(b.name)));
      setShowAddModal(false);
    }
  }

  async function handleToggleActive(campus) {
    setTogglingId(campus.id);
    try {
      const { campus: updated } = campus.isActive ? await deactivateCampus(campus.id) : await activateCampus(campus.id);
      setCampuses((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
    } catch (err) {
      setError(err.message);
    } finally {
      setTogglingId(null);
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
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-lg font-semibold text-ink">Campuses</h1>
            <p className="mt-1 text-sm text-ink-muted">
              Students are auto-assigned to a campus by their email domain at registration. A problem
              statement can be selected once per campus.
            </p>
          </div>
          <button
            onClick={() => setShowAddModal(true)}
            className="shrink-0 rounded-md bg-primary px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-primary/90"
          >
            + Add Campus
          </button>
        </div>

        {error && <p className="mt-6 text-sm text-danger">{error}</p>}
        {!error && !campuses && <p className="mt-6 text-sm text-ink-muted">Loading campuses...</p>}
        {campuses && campuses.length === 0 && <p className="mt-6 text-sm text-ink-muted">No campuses yet.</p>}

        {campuses && campuses.length > 0 && (
          <div className="mt-6 overflow-x-auto rounded-md border border-surface-border bg-white">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-surface-border bg-surface-subtle text-xs uppercase tracking-wide text-ink-muted">
                <tr>
                  <th className="px-4 py-3 font-medium">Name</th>
                  <th className="px-4 py-3 font-medium">Email Domain</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody>
                {campuses.map((campus) => (
                  <tr key={campus.id} className="border-b border-surface-border last:border-0">
                    <td className="px-4 py-3 text-ink">{campus.name}</td>
                    <td className="px-4 py-3 text-ink-muted">@{campus.emailDomain}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center rounded border px-2 py-0.5 text-[11px] font-medium uppercase tracking-wide ${
                          campus.isActive
                            ? "border-success/20 bg-success/10 text-success"
                            : "border-surface-border bg-surface-subtle text-ink-muted"
                        }`}
                      >
                        {campus.isActive ? "Active" : "Inactive"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-4">
                        <button
                          onClick={() => setEditingCampus(campus)}
                          className="text-xs font-medium text-accent hover:underline"
                        >
                          Edit
                        </button>
                        <button
                          onClick={() => handleToggleActive(campus)}
                          disabled={togglingId === campus.id}
                          className="text-xs font-medium text-ink-muted hover:underline disabled:opacity-60"
                        >
                          {togglingId === campus.id ? "Working..." : campus.isActive ? "Deactivate" : "Activate"}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </main>

      {showAddModal && <CampusModal onClose={() => setShowAddModal(false)} onSave={handleSave} />}
      {editingCampus && (
        <CampusModal campus={editingCampus} onClose={() => setEditingCampus(null)} onSave={handleSave} />
      )}
    </div>
  );
}

export default CampusListPage;
