import { useEffect, useMemo, useState } from "react";
import { m } from "framer-motion";
import { listStudents } from "../api/students";
import { addVivaEligible } from "../api/viva";
import { MotionModal } from "./VivaMotion";
import VivaAvatar from "./VivaAvatar";
import { IconCheck, IconSearch } from "./VivaIcons";

// Render inside <AnimatePresence>.
function VivaAddStudentsModal({ campuses, eligibleIds, onClose, onAdded }) {
  const defaultCampus = campuses.find((campus) => campus.name === "ADYPU")?.name || "";
  const [students, setStudents] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [campus, setCampus] = useState(defaultCampus);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(new Set());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    listStudents()
      .then((data) => setStudents(data.students))
      .catch((err) => setLoadError(err.message));
  }, []);

  const visible = useMemo(() => {
    if (!students) return [];
    const text = query.trim().toLowerCase();
    return students.filter(
      (student) =>
        !eligibleIds.has(String(student.id)) &&
        (!campus || student.campus === campus) &&
        (!text ||
          student.name.toLowerCase().includes(text) ||
          student.email.toLowerCase().includes(text) ||
          (student.urn || "").toLowerCase().includes(text))
    );
  }, [students, campus, query, eligibleIds]);

  const selectable = visible.filter((student) => student.urn && student.campus);
  const allSelected = selectable.length > 0 && selectable.every((student) => selected.has(student.id));

  function toggle(id) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAll() {
    setSelected((prev) => {
      const next = new Set(prev);
      for (const student of selectable) {
        if (allSelected) next.delete(student.id);
        else next.add(student.id);
      }
      return next;
    });
  }

  async function handleAdd() {
    setSaving(true);
    setError(null);
    try {
      const data = await addVivaEligible([...selected]);
      onAdded(data.result);
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  }

  return (
    <MotionModal ariaLabel="Add eligible students" onClose={() => !saving && onClose()} maxWidthClassName="max-w-2xl">
      <h2 className="text-[17px] font-semibold tracking-tight text-ink">Add students</h2>
      <p className="mt-1 text-sm text-ink-muted">Only students on the list can book a viva, and only for their own campus.</p>

      <div className="mt-4 flex flex-wrap gap-2">
        <label className="sr-only" htmlFor="addCampus">
          Campus
        </label>
        <select
          id="addCampus"
          value={campus}
          onChange={(event) => setCampus(event.target.value)}
          className="rounded-lg border border-surface-border bg-surface-subtle/60 px-3 py-2 text-sm text-ink outline-none focus:border-accent"
        >
          <option value="">All campuses</option>
          {campuses.map((c) => (
            <option key={c.id} value={c.name}>
              {c.name}
            </option>
          ))}
        </select>
        <div className="relative min-w-[200px] flex-1">
          <label className="sr-only" htmlFor="addSearch">
            Search students
          </label>
          <IconSearch className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
          <input
            id="addSearch"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Name, URN or email"
            className="w-full rounded-lg border border-surface-border bg-surface-subtle/60 py-2 pl-9 pr-3 text-sm outline-none transition-shadow focus:border-accent focus:bg-white focus:ring-4 focus:ring-accent/10"
          />
        </div>
      </div>

      <div className="mt-3 overflow-hidden rounded-xl ring-1 ring-inset ring-surface-border/80">
        {visible.length > 0 && (
          <button
            type="button"
            onClick={toggleAll}
            className="flex w-full items-center gap-3 border-b border-surface-border/70 bg-surface-subtle/60 px-3 py-2 text-left text-xs font-medium text-ink-muted hover:text-ink"
          >
            <Check checked={allSelected} />
            Select all {selectable.length} shown
          </button>
        )}
        <div className="max-h-80 overflow-y-auto">
          {loadError && <p className="p-4 text-sm text-danger">Unable to load students. Please try again.</p>}
          {!loadError && !students && <div className="m-3 h-24 animate-pulse rounded-lg bg-surface-light/60" aria-label="Loading students" />}
          {students && visible.length === 0 && <p className="p-4 text-sm text-ink-muted">No students to add.</p>}
          <ul className="divide-y divide-surface-border/60">
            {visible.map((student) => {
              const reason = !student.urn ? "No URN" : !student.campus ? "No campus" : null;
              const isSelected = selected.has(student.id);
              return (
                <li key={student.id}>
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={isSelected}
                    disabled={Boolean(reason)}
                    onClick={() => toggle(student.id)}
                    className={`flex w-full items-center gap-3 px-3 py-2 text-left transition-colors ${
                      reason ? "cursor-not-allowed opacity-60" : isSelected ? "bg-accent/[0.05]" : "hover:bg-surface-subtle"
                    }`}
                  >
                    <Check checked={isSelected} />
                    <VivaAvatar name={student.name} size="sm" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm text-ink">{student.name}</span>
                      <span className="block text-[11px] tabular-nums text-ink-muted">
                        {student.urn || "—"} · {student.campus || "No campus"}
                      </span>
                    </span>
                    {reason && <span className="rounded-full bg-warning/10 px-2 py-0.5 text-[11px] font-medium text-warning">{reason}</span>}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      </div>

      {error && <p className="mt-3 rounded-lg bg-danger/5 px-3 py-2 text-sm text-danger">{error}</p>}
      <div className="mt-5 flex items-center justify-between gap-2">
        <span className="text-xs tabular-nums text-ink-muted">{selected.size} selected</span>
        <span className="flex gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="rounded-lg px-4 py-2 text-sm font-medium text-ink-muted transition-colors hover:bg-surface-light hover:text-ink"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleAdd}
            disabled={saving || selected.size === 0}
            className="rounded-lg bg-primary px-5 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-accent disabled:cursor-not-allowed disabled:opacity-40"
          >
            {saving ? "Adding…" : `Add ${selected.size || ""} student${selected.size === 1 ? "" : "s"}`}
          </button>
        </span>
      </div>
    </MotionModal>
  );
}

function Check({ checked }) {
  return (
    <span
      aria-hidden="true"
      className={`flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-md transition-colors ${
        checked ? "bg-accent text-white" : "bg-white ring-1 ring-inset ring-surface-border"
      }`}
    >
      {checked && (
        <m.span initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}>
          <IconCheck className="h-3 w-3" />
        </m.span>
      )}
    </span>
  );
}

export default VivaAddStudentsModal;
