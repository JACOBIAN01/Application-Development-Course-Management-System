import { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence, m } from "framer-motion";
import { cancelVivaBooking, listVivaEligible, removeVivaEligible } from "../api/viva";
import { useToast } from "../context/ToastContext";
import { formatVivaDate, formatVivaTime } from "../utils/vivaTime";
import VivaAddStudentsModal from "./VivaAddStudentsModal";
import VivaRescheduleModal from "./VivaRescheduleModal";
import ConfirmModal from "./ConfirmModal";
import VivaAvatar from "./VivaAvatar";
import { Segmented, listItem, listStagger } from "./VivaMotion";
import { IconCheck, IconMove, IconPlus, IconReport, IconSearch, IconUsers, IconX } from "./VivaIcons";

function Stat({ label, value, tone = "default" }) {
  const toneClass = tone === "success" ? "text-success" : tone === "muted" ? "text-ink-muted" : "text-ink";
  return (
    <div className="flex-1 rounded-2xl border border-surface-border/70 bg-white px-5 py-4 shadow-card">
      <p className="text-xs font-medium uppercase tracking-wider text-ink-muted">{label}</p>
      <m.p key={value} initial={{ opacity: 0.4, y: 4 }} animate={{ opacity: 1, y: 0 }} className={`mt-1 text-2xl font-semibold tabular-nums tracking-tight ${toneClass}`}>
        {value}
      </m.p>
    </div>
  );
}

function VivaEligibleTab({ isAdmin, campuses, onEvaluate }) {
  const { showToast } = useToast();
  const [entries, setEntries] = useState(null);
  const [error, setError] = useState(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [adding, setAdding] = useState(false);
  const [pending, setPending] = useState(null);
  const [rescheduling, setRescheduling] = useState(null);

  const load = useCallback(() => {
    setError(null);
    return listVivaEligible()
      .then((data) => setEntries(data.students))
      .catch((err) => setError(err.message));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const eligibleIds = useMemo(() => new Set((entries || []).map((entry) => String(entry.student.id))), [entries]);
  const bookedCount = (entries || []).filter((entry) => entry.booking).length;
  const total = entries?.length ?? 0;

  const visible = useMemo(() => {
    const text = query.trim().toLowerCase();
    return (entries || []).filter(({ student, booking }) => {
      if (filter === "booked" && !booking) return false;
      if (filter === "unbooked" && booking) return false;
      return (
        !text ||
        student.name.toLowerCase().includes(text) ||
        (student.urn || "").toLowerCase().includes(text) ||
        (student.campus || "").toLowerCase().includes(text)
      );
    });
  }, [entries, query, filter]);

  function handleAdded(result) {
    setAdding(false);
    const skipped = result.skipped.length ? ` ${result.skipped.length} skipped (no URN or campus).` : "";
    showToast(`${result.added} student${result.added === 1 ? "" : "s"} added.${skipped}`);
    load();
  }

  const filterOptions = [
    { value: "all", label: "All", badge: total },
    { value: "booked", label: "Booked", badge: bookedCount },
    { value: "unbooked", label: "Not booked", badge: total - bookedCount },
  ];

  return (
    <section className="flex flex-col gap-5">
      <div className="flex flex-col gap-3 sm:flex-row">
        <Stat label="Eligible" value={entries ? total : "–"} />
        <Stat label="Booked" value={entries ? bookedCount : "–"} tone="success" />
        <Stat label="Not booked" value={entries ? total - bookedCount : "–"} tone="muted" />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented options={filterOptions} value={filter} onChange={setFilter} ariaLabel="Filter students" size="sm" />
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <label className="sr-only" htmlFor="eligibleSearch">
              Search eligible students
            </label>
            <IconSearch className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
            <input
              id="eligibleSearch"
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search"
              className="w-56 rounded-lg border border-surface-border bg-white py-1.5 pl-9 pr-3 text-sm outline-none transition-shadow focus:border-accent focus:ring-4 focus:ring-accent/10"
            />
          </div>
          <m.button
            type="button"
            whileTap={{ scale: 0.97 }}
            onClick={() => setAdding(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-1.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-accent"
          >
            <IconPlus className="h-4 w-4" />
            Add Students
          </m.button>
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-surface-border/70 bg-white shadow-card">
        {error && <p className="m-4 rounded-lg bg-danger/5 px-3 py-2 text-sm text-danger">Unable to load the eligible list. Please try again.</p>}
        {!error && !entries && <div className="m-4 h-40 animate-pulse rounded-xl bg-surface-light/60" aria-label="Loading eligible students" />}
        {entries && entries.length === 0 && (
          <div className="flex flex-col items-center px-6 py-12 text-center">
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-surface-light text-primary">
              <IconUsers className="h-5 w-5" />
            </span>
            <p className="mt-3 text-sm font-medium text-ink">No students on the viva list yet</p>
            <p className="mt-1 text-xs text-ink-muted">Use Add Students to choose who can book a viva.</p>
          </div>
        )}
        {entries && entries.length > 0 && visible.length === 0 && <p className="p-6 text-center text-sm text-ink-muted">No students match.</p>}
        {visible.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-sm">
              <thead className="border-b border-surface-border/70 text-[11px] uppercase tracking-wider text-ink-muted">
                <tr>
                  <th className="px-5 py-3 font-medium">Student</th>
                  <th className="px-5 py-3 font-medium">Campus</th>
                  <th className="px-5 py-3 font-medium">Viva</th>
                  <th className="px-5 py-3 text-right font-medium">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <m.tbody key={filter} variants={listStagger} initial="initial" animate="animate" className="divide-y divide-surface-border/60">
                {visible.map(({ student, booking }, index) => (
                  <m.tr key={student.id} custom={index} variants={listItem} className="group transition-colors hover:bg-surface-subtle/60">
                    <td className="px-5 py-3">
                      <button type="button" onClick={() => onEvaluate(student.id)} className="flex items-center gap-3 text-left">
                        <VivaAvatar name={student.name} size="sm" />
                        <span>
                          <span className="block font-medium text-ink group-hover:text-accent">{student.name}</span>
                          <span className="block text-[11px] tabular-nums text-ink-muted">{student.urn}</span>
                        </span>
                      </button>
                    </td>
                    <td className="px-5 py-3">
                      <span className="rounded-md bg-surface-light px-1.5 py-0.5 text-[11px] font-medium text-primary">{student.campus}</span>
                    </td>
                    <td className="px-5 py-3">
                      {booking ? (
                        <span className="flex items-center gap-2">
                          <span className="h-1.5 w-1.5 rounded-full bg-success" aria-hidden="true" />
                          <span>
                            <span className="block tabular-nums text-ink">
                              {formatVivaDate(booking.startAt)}, {formatVivaTime(booking.startAt)}
                            </span>
                            <span className="flex items-center gap-1 text-[11px] text-ink-muted">
                              {booking.instructorName}
                              {booking.attendance === "present" && <IconCheck className="h-3 w-3 text-success" />}
                              {booking.attendance === "absent" && <IconX className="h-3 w-3 text-danger" />}
                            </span>
                          </span>
                        </span>
                      ) : (
                        <span className="flex items-center gap-2 text-ink-muted">
                          <span className="h-1.5 w-1.5 rounded-full bg-surface-border" aria-hidden="true" />
                          Not booked
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3 text-right">
                      <span className="inline-flex justify-end gap-1 text-xs font-medium">
                        <button
                          type="button"
                          onClick={() => onEvaluate(student.id)}
                          className="inline-flex items-center gap-1 rounded-md bg-accent/[0.07] px-2 py-1 text-accent transition-colors hover:bg-accent hover:text-white"
                        >
                          <IconReport className="h-3.5 w-3.5" />
                          View report
                        </button>
                        {booking && isAdmin && (
                          <>
                            <button
                              type="button"
                              onClick={() => setRescheduling({ booking: { ...booking, student }, campusId: student.campusId })}
                              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-accent transition-colors hover:bg-accent/[0.07]"
                            >
                              <IconMove className="h-3.5 w-3.5" />
                              Move
                            </button>
                            <button
                              type="button"
                              onClick={() => setPending({ type: "cancel", student, booking })}
                              className="rounded-md px-2 py-1 text-danger transition-colors hover:bg-danger/[0.06]"
                            >
                              Cancel booking
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => setPending({ type: "remove", student, booking })}
                          className="rounded-md px-2 py-1 text-ink-muted transition-colors hover:bg-danger/[0.06] hover:text-danger"
                        >
                          Remove
                        </button>
                      </span>
                    </td>
                  </m.tr>
                ))}
              </m.tbody>
            </table>
          </div>
        )}
      </div>

      <AnimatePresence>
        {adding && <VivaAddStudentsModal key="add" campuses={campuses} eligibleIds={eligibleIds} onClose={() => setAdding(false)} onAdded={handleAdded} />}
        {pending?.type === "remove" && (
          <ConfirmModal
            key="remove"
            title={`Remove ${pending.student.name}?`}
            message={
              pending.booking
                ? "They will no longer be able to book, and their current viva booking will be cancelled."
                : "They will no longer be able to book a viva slot."
            }
            confirmLabel="Remove"
            tone="danger"
            onConfirm={async () => {
              await removeVivaEligible(pending.student.id);
              setPending(null);
              showToast("Student removed from the viva list.");
              load();
            }}
            onClose={() => setPending(null)}
          />
        )}
        {pending?.type === "cancel" && (
          <ConfirmModal
            key="cancel"
            title="Cancel this booking?"
            message={`${pending.student.name} will lose their seat, see a notice, and can book again.`}
            confirmLabel="Cancel booking"
            tone="danger"
            onConfirm={async () => {
              await cancelVivaBooking(pending.booking.id);
              setPending(null);
              showToast("Booking cancelled.");
              load();
            }}
            onClose={() => setPending(null)}
          />
        )}
        {rescheduling && (
          <VivaRescheduleModal
            key="reschedule"
            booking={rescheduling.booking}
            campusId={rescheduling.campusId}
            onClose={() => setRescheduling(null)}
            onDone={() => {
              setRescheduling(null);
              load();
            }}
          />
        )}
      </AnimatePresence>
    </section>
  );
}

export default VivaEligibleTab;
