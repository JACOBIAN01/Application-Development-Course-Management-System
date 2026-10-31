import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, m } from "framer-motion";
import { getVivaReport, reopenVivaJoin, saveVivaMark, setVivaAttendance } from "../api/viva";
import { getStudentProjects } from "../api/students";
import { getProjectTimeline } from "../api/projects";
import { useToast } from "../context/ToastContext";
import { formatVivaDate, formatVivaRange, formatVivaTime } from "../utils/vivaTime";
import ProjectCard from "./ProjectCard";
import Timeline from "./Timeline";
import CommitDetailModal from "./CommitDetailModal";
import CampusBadge from "./CampusBadge";
import ConfirmModal from "./ConfirmModal";
import VivaAvatar from "./VivaAvatar";
import { EASE, Segmented, listItem, listStagger } from "./VivaMotion";
import { IconBook, IconCalendar, IconRefresh, IconUser, IconVideo } from "./VivaIcons";

const SEAT_MS = 15 * 60000;

function ProjectTimelineToggle({ projectId }) {
  const [open, setOpen] = useState(false);
  const [weeks, setWeeks] = useState(null);
  const [error, setError] = useState(null);
  const [selectedSha, setSelectedSha] = useState(null);

  function toggle() {
    const next = !open;
    setOpen(next);
    if (next && !weeks) {
      getProjectTimeline(projectId)
        .then((data) => setWeeks(data.weeks))
        .catch((err) => setError(err.message));
    }
  }

  return (
    <div className="mt-2">
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium text-accent transition-colors hover:bg-accent/[0.07]"
      >
        <m.span animate={{ rotate: open ? 90 : 0 }} className="inline-block">
          ›
        </m.span>
        {open ? "Hide commit timeline" : "View commit timeline"}
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <m.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1, transition: { duration: 0.3, ease: EASE } }}
            exit={{ height: 0, opacity: 0, transition: { duration: 0.2 } }}
            className="overflow-hidden"
          >
            <div className="mt-2 rounded-2xl border border-surface-border/70 bg-white p-4">
              {error && <p className="text-sm text-danger">Unable to load the timeline. Please try again.</p>}
              {!error && !weeks && <div className="h-24 animate-pulse rounded-xl bg-surface-light/60" aria-label="Loading timeline" />}
              {weeks && <Timeline weeks={weeks} onSelectCommit={setSelectedSha} />}
            </div>
          </m.div>
        )}
      </AnimatePresence>
      {selectedSha && <CommitDetailModal projectId={projectId} sha={selectedSha} onClose={() => setSelectedSha(null)} />}
    </div>
  );
}

function MarkPanel({ studentId, viva, onSaved }) {
  const { showToast } = useToast();
  const [value, setValue] = useState(viva.mark ?? "");
  const [loaded, setLoaded] = useState(viva.mark);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [conflict, setConflict] = useState(null);
  const [justSaved, setJustSaved] = useState(false);

  useEffect(() => {
    setValue(viva.mark ?? "");
    setLoaded(viva.mark);
  }, [viva.mark]);

  const dirty = String(value) !== String(loaded ?? "");

  async function save(force = false) {
    setSaving(true);
    setError(null);
    try {
      const data = await saveVivaMark(studentId, { value: value === "" ? null : Number(value), expectedOldValue: loaded, force });
      setLoaded(data.mark);
      setValue(data.mark ?? "");
      setConflict(null);
      setJustSaved(true);
      setTimeout(() => setJustSaved(false), 1800);
      showToast("Viva mark saved to sheet.");
      onSaved?.();
    } catch (err) {
      if (err.status === 409) {
        // Show what the sheet holds now and let them choose.
        const latest = await getVivaReport(studentId).catch(() => null);
        setConflict({ sheetValue: latest?.report.viva.mark ?? null });
      } else {
        setError(err.message);
      }
    } finally {
      setSaving(false);
    }
  }

  if (!viva.sheetConfigured) {
    return (
      <p className="rounded-xl bg-warning/[0.07] px-3 py-2.5 text-sm text-warning">
        No Viva Marks sheet is configured for this student's campus, so marks can't be saved yet.
      </p>
    );
  }

  return (
    <div>
      <label htmlFor="vivaMark" className="text-xs font-medium uppercase tracking-wider text-ink-muted">
        Viva mark
      </label>
      <div className="mt-2 flex items-end gap-3">
        <div className="flex items-baseline gap-1.5 rounded-2xl bg-surface-subtle px-4 py-2 ring-1 ring-inset ring-surface-border/70 transition-shadow focus-within:bg-white focus-within:ring-2 focus-within:ring-accent/40">
          <input
            id="vivaMark"
            type="number"
            inputMode="decimal"
            min={0}
            max={viva.maxMarks}
            step="0.5"
            value={value}
            placeholder="–"
            onChange={(event) => setValue(event.target.value)}
            className="w-16 bg-transparent text-4xl font-semibold tabular-nums tracking-tight text-ink outline-none placeholder:text-ink-muted/40 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
          />
          <span className="text-lg font-medium text-ink-muted">/ {viva.maxMarks}</span>
        </div>
        <div className="flex flex-col gap-1.5 pb-1">
          <m.button
            type="button"
            onClick={() => save(false)}
            disabled={saving || !dirty}
            whileTap={{ scale: 0.97 }}
            className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-accent disabled:cursor-not-allowed disabled:opacity-40"
          >
            {saving ? "Saving…" : "Save to Sheet"}
          </m.button>
          <AnimatePresence mode="wait" initial={false}>
            {justSaved ? (
              <m.span key="saved" initial={{ opacity: 0, y: 2 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="text-xs font-medium text-success">
                Saved to sheet
              </m.span>
            ) : dirty ? (
              <m.span key="dirty" initial={{ opacity: 0, y: 2 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="text-xs text-warning">
                Unsaved change
              </m.span>
            ) : (
              <m.span key="synced" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="text-xs text-ink-muted">
                {loaded === null || loaded === undefined ? "Not evaluated yet" : "Matches the sheet"}
              </m.span>
            )}
          </AnimatePresence>
        </div>
      </div>
      {viva.error && <p className="mt-2 text-xs text-danger">Couldn't read the sheet: {viva.error}</p>}
      {error && <p className="mt-2 rounded-lg bg-danger/5 px-3 py-2 text-sm text-danger">{error}</p>}

      <AnimatePresence>
        {conflict && (
          <ConfirmModal
            key="conflict"
            title="The sheet has changed"
            message={`Since you opened this student, the sheet was updated to ${conflict.sheetValue ?? "no mark"}. Overwrite it with ${
              value === "" ? "no mark" : value
            }?`}
            confirmLabel="Overwrite"
            onConfirm={() => save(true)}
            onClose={() => {
              setConflict(null);
              setLoaded(conflict.sheetValue);
              setValue(conflict.sheetValue ?? "");
            }}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

const ATTENDANCE_OPTIONS = [
  { value: "none", label: "Not marked" },
  { value: "present", label: "Present" },
  { value: "absent", label: "Absent" },
];

function AttendancePanel({ booking, onChanged }) {
  const { showToast } = useToast();
  const [busy, setBusy] = useState(false);

  async function change(next) {
    if (busy) return;
    setBusy(true);
    try {
      await setVivaAttendance(booking.id, next === "none" ? null : next);
      onChanged();
    } catch (err) {
      showToast(err.message, "danger");
    } finally {
      setBusy(false);
    }
  }

  async function reopen() {
    setBusy(true);
    try {
      const data = await reopenVivaJoin(booking.id);
      showToast(`Join reopened until ${formatVivaTime(data.joinOverrideUntil)} IST.`);
      onChanged();
    } catch (err) {
      showToast(err.message, "danger");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <span className="text-xs font-medium uppercase tracking-wider text-ink-muted">Attendance</span>
      <Segmented options={ATTENDANCE_OPTIONS} value={booking.attendance || "none"} onChange={change} ariaLabel="Attendance" size="sm" />
      <button
        type="button"
        disabled={busy}
        onClick={reopen}
        className="inline-flex w-fit items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium text-accent ring-1 ring-inset ring-accent/25 transition-colors hover:bg-accent/[0.07] disabled:opacity-50"
      >
        <IconVideo className="h-3.5 w-3.5" />
        Reopen Join for 10 min
      </button>
    </div>
  );
}

// Everything an instructor needs during one student's viva, on one card.
function VivaStudentReport({ studentId, onChanged }) {
  const [report, setReport] = useState(null);
  const [projects, setProjects] = useState(null);
  const [error, setError] = useState(null);

  const load = useCallback(() => {
    setError(null);
    return getVivaReport(studentId)
      .then((data) => setReport(data.report))
      .catch((err) => setError(err.message));
  }, [studentId]);

  useEffect(() => {
    setReport(null);
    setProjects(null);
    load();
    getStudentProjects(studentId)
      .then((data) => setProjects(data.projects))
      .catch(() => setProjects([]));
  }, [studentId, load]);

  function handleChanged() {
    load();
    onChanged?.();
  }

  if (error) {
    return <p className="rounded-2xl bg-danger/5 px-4 py-3 text-sm text-danger">Unable to load this student's report. Please try again.</p>;
  }
  if (!report) {
    return (
      <div className="flex flex-col gap-4" aria-label="Loading student report">
        <div className="h-48 animate-pulse rounded-2xl bg-surface-light/60" />
        <div className="h-32 animate-pulse rounded-2xl bg-surface-light/60" />
      </div>
    );
  }

  const { student, booking, viva } = report;

  return (
    <div className="flex flex-col gap-6">
      <section className="overflow-hidden rounded-2xl border border-surface-border/70 bg-white shadow-card">
        <div className="flex flex-wrap items-start gap-4 p-6">
          <VivaAvatar name={student.name} size="lg" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-xl font-semibold tracking-tight text-ink">{student.name}</h3>
              <CampusBadge campus={student.campus} />
            </div>
            <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-muted">
              <span className="flex items-center gap-1.5 tabular-nums">
                <IconUser className="h-3.5 w-3.5" />
                {student.urn || "No URN"}
              </span>
              <span>{student.email}</span>
              <span className="flex items-center gap-1.5">
                <IconCalendar className="h-3.5 w-3.5" />
                {booking
                  ? `${formatVivaDate(booking.startAt)}, ${formatVivaRange(booking.startAt, new Date(new Date(booking.startAt).getTime() + SEAT_MS))} · ${booking.instructorName}`
                  : "No viva booked"}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={load}
            className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium text-ink-muted ring-1 ring-inset ring-surface-border transition-colors hover:bg-surface-subtle hover:text-ink"
          >
            <IconRefresh className="h-3.5 w-3.5" />
            Reload from Sheet
          </button>
        </div>
        <div className="grid gap-6 border-t border-surface-border/70 bg-surface-subtle/50 p-6 md:grid-cols-[minmax(0,1fr)_auto]">
          <MarkPanel studentId={student.id} viva={viva} onSaved={onChanged} />
          {booking && <AttendancePanel booking={booking} onChanged={handleChanged} />}
        </div>
      </section>

      <section>
        <h4 className="flex items-center gap-2 text-[15px] font-semibold tracking-tight text-ink">
          <IconBook className="h-4 w-4 text-ink-muted" />
          Projects
        </h4>
        {!projects && <div className="mt-3 h-40 animate-pulse rounded-2xl bg-surface-light/60" aria-label="Loading projects" />}
        {projects && projects.length === 0 && <p className="mt-3 text-sm text-ink-muted">No projects found.</p>}
        {projects && projects.length > 0 && (
          <m.div variants={listStagger} initial="initial" animate="animate" className="mt-3 flex flex-col gap-5">
            {projects.map((project, index) => (
              <m.div key={project.id} custom={index} variants={listItem}>
                <ProjectCard project={project} />
                <ProjectTimelineToggle projectId={project.id} />
              </m.div>
            ))}
          </m.div>
        )}
      </section>
    </div>
  );
}

export default VivaStudentReport;
