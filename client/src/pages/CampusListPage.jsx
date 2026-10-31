import { useEffect, useState } from "react";
import { listCampuses, createCampus, updateCampus, activateCampus, deactivateCampus } from "../api/campuses";
import { m } from "framer-motion";
import AdminShell from "../components/AdminShell";
import { EmptyPanel, Skeleton, ui } from "../components/adminUi";
import { listItem, listStagger } from "../components/VivaMotion";
import { IconBuilding, IconPencil, IconPlus } from "../components/VivaIcons";
import CampusModal from "../components/CampusModal";

function CampusListPage() {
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
    <AdminShell
      title="Campuses"
      subtitle="Students are auto-assigned to a campus by their email domain at registration. A problem statement can be selected once per campus."
      width="lg"
      actions={
        <m.button type="button" whileTap={{ scale: 0.97 }} onClick={() => setShowAddModal(true)} className={ui.primaryBtn}>
          <IconPlus className="h-4 w-4" />
          Add Campus
        </m.button>
      }
    >
      {error && <p className={`${ui.error} mb-4`}>{error}</p>}
      {!error && !campuses && <Skeleton className="h-56" label="Loading campuses" />}
      {campuses && campuses.length === 0 && <EmptyPanel icon={<IconBuilding className="h-5 w-5" />} title="No campuses yet" hint="Add a campus to start assigning students by email domain." />}

      {campuses && campuses.length > 0 && (
        <m.ul variants={listStagger} initial="initial" animate="animate" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {campuses.map((campus, index) => (
            <m.li key={campus.id} custom={index} variants={listItem} layout className={`${ui.card} flex flex-col p-5`}>
              <div className="flex items-start justify-between gap-3">
                <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${campus.isActive ? "bg-accent/10 text-accent" : "bg-surface-light text-ink-muted"}`}>
                  <IconBuilding className="h-5 w-5" />
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                    campus.isActive ? "bg-success/10 text-success" : "bg-surface-light text-ink-muted"
                  }`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${campus.isActive ? "bg-success" : "bg-ink-muted/50"}`} aria-hidden="true" />
                  {campus.isActive ? "Active" : "Inactive"}
                </span>
              </div>
              <p className="mt-4 text-lg font-semibold tracking-tight text-ink">{campus.name}</p>
              <p className="font-mono text-[13px] text-ink-muted">@{campus.emailDomain}</p>
              <div className="mt-4 flex gap-1 border-t border-surface-border/60 pt-3">
                <button type="button" onClick={() => setEditingCampus(campus)} className={ui.linkAction}>
                  <IconPencil className="h-3.5 w-3.5" />
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => handleToggleActive(campus)}
                  disabled={togglingId === campus.id}
                  className={campus.isActive ? ui.dangerAction : ui.linkAction}
                >
                  {togglingId === campus.id ? "Working…" : campus.isActive ? "Deactivate" : "Activate"}
                </button>
              </div>
            </m.li>
          ))}
        </m.ul>
      )}

      {showAddModal && <CampusModal onClose={() => setShowAddModal(false)} onSave={handleSave} />}
      {editingCampus && (
        <CampusModal campus={editingCampus} onClose={() => setEditingCampus(null)} onSave={handleSave} />
      )}
    </AdminShell>
  );
}

export default CampusListPage;
