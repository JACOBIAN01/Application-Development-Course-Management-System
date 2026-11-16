import { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence, m } from "framer-motion";
import {
  cancelVivaBooking,
  deleteVivaSlot,
  exportVivaSchedule,
  listVivaSlots,
  previewVivaRelease,
  releaseVivaSlots,
} from "../api/viva";
import { useToast } from "../context/ToastContext";
import { downloadCsv } from "../utils/csv";
import { VIVA_HOURS, formatHourLabel, formatVivaDate, formatVivaTime, todayDateKey, vivaDateKey } from "../utils/vivaTime";
import ConfirmModal from "./ConfirmModal";
import VivaRescheduleModal from "./VivaRescheduleModal";
import VivaAvatar from "./VivaAvatar";
import { Segmented, SPRING, listItem, listStagger } from "./VivaMotion";
import { IconCalendar, IconCheck, IconDownload, IconMove, IconReport, IconTrash, IconX } from "./VivaIcons";

const fieldClass =
  "mt-1.5 w-full rounded-lg border border-surface-border bg-surface-subtle/60 px-3 py-2 text-sm text-ink outline-none transition-shadow focus:border-accent focus:bg-white focus:ring-4 focus:ring-accent/10";
const labelClass = "text-xs font-medium uppercase tracking-wider text-ink-muted";

function ReleaseForm({ isAdmin, currentUserId, campuses, instructors, hasMeetLink, onReleased }) {
  const { showToast } = useToast();
  const defaultCampus = campuses.find((campus) => campus.name === "ADYPU") || campuses[0];
  const [campusId, setCampusId] = useState(defaultCampus?.id || "");
  const [instructorId, setInstructorId] = useState(currentUserId);
  const [date, setDate] = useState("");
  const [hours, setHours] = useState([]);
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState(null);
  const [checking, setChecking] = useState(false);

  const releasingForSelf = instructorId === currentUserId;
  const blockedByMeetLink = releasingForSelf && !hasMeetLink;
  const selectedCampus = campuses.find((campus) => campus.id === campusId);

  function toggleHour(hour) {
    setHours((prev) => (prev.includes(hour) ? prev.filter((h) => h !== hour) : [...prev, hour].sort((a, b) => a - b)));
  }

  const input = { date, hours, campusId, instructorId: releasingForSelf ? undefined : instructorId };

  async function handleReview(event) {
    event.preventDefault();
    setChecking(true);
    setError(null);
    try {
      const data = await previewVivaRelease(input);
      setPreview(data.preview);
    } catch (err) {
      setError(err.message);
    } finally {
      setChecking(false);
    }
  }

  async function handleRelease() {
    const data = await releaseVivaSlots(input);
    showToast(`${data.result.created} slot${data.result.created === 1 ? "" : "s"} released.`);
    setPreview(null);
    setHours([]);
    onReleased();
  }

  return (
    <form onSubmit={handleReview} className="rounded-2xl border border-surface-border/70 bg-white shadow-card">
      <div className="p-6">
        <h3 className="text-[15px] font-semibold tracking-tight text-ink">Release slots</h3>
        <p className="mt-0.5 text-sm text-ink-muted">Each hour opens four 15-minute seats.</p>

        <div className={`mt-5 grid gap-4 ${isAdmin ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}>
          {isAdmin && (
            <label className="block">
              <span className={labelClass}>Instructor</span>
              <select value={instructorId} onChange={(event) => setInstructorId(event.target.value)} className={fieldClass}>
                {instructors.map((instructor) => (
                  <option key={instructor.id} value={instructor.id}>
                    {instructor.name}
                    {instructor.id === currentUserId ? " (you)" : instructor.hasMeetLink ? "" : " (no Meet link)"}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="block">
            <span className={labelClass}>Campus</span>
            <select value={campusId} onChange={(event) => setCampusId(event.target.value)} className={fieldClass}>
              {campuses.map((campus) => (
                <option key={campus.id} value={campus.id}>
                  {campus.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className={labelClass}>Date</span>
            <input type="date" value={date} min={todayDateKey()} onChange={(event) => setDate(event.target.value)} className={fieldClass} required />
          </label>
        </div>

        <fieldset className="mt-5">
          <legend className={labelClass}>Hours (IST)</legend>
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6">
            {VIVA_HOURS.map((hour) => {
              const checked = hours.includes(hour);
              return (
                <m.label
                  key={hour}
                  whileTap={{ scale: 0.97 }}
                  className={`relative flex cursor-pointer items-center justify-center gap-1.5 rounded-xl px-2 py-2.5 text-xs font-medium tabular-nums transition-colors focus-within:ring-2 focus-within:ring-accent ${
                    checked ? "text-white" : "bg-surface-subtle text-ink ring-1 ring-inset ring-surface-border/70 hover:bg-surface-light"
                  }`}
                >
                  <input type="checkbox" checked={checked} onChange={() => toggleHour(hour)} className="sr-only" />
                  <AnimatePresence>
                    {checked && (
                      <m.span
                        initial={{ opacity: 0, scale: 0.9 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.9 }}
                        transition={SPRING}
                        className="absolute inset-0 rounded-xl bg-primary"
                      />
                    )}
                  </AnimatePresence>
                  <span className="relative flex items-center gap-1">
                    {checked && <IconCheck className="h-3.5 w-3.5" />}
                    {formatHourLabel(hour)}
                  </span>
                </m.label>
              );
            })}
          </div>
        </fieldset>

        <AnimatePresence>
          {selectedCampus && !selectedCampus.vivaSheetConfigured && (
            <m.p key="sheet" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="mt-4 overflow-hidden rounded-xl bg-warning/[0.07] px-3 py-2 text-xs text-warning">
              {selectedCampus.name} has no Viva Marks sheet configured, so marks for these students can't be saved until it is.
            </m.p>
          )}
          {blockedByMeetLink && (
            <m.p key="meet" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="mt-4 overflow-hidden rounded-xl bg-warning/[0.07] px-3 py-2 text-xs text-warning">
              Save your Google Meet link above before releasing slots.
            </m.p>
          )}
        </AnimatePresence>
        {error && <p className="mt-4 rounded-xl bg-danger/5 px-3 py-2 text-sm text-danger">{error}</p>}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-b-2xl border-t border-surface-border/70 bg-surface-subtle/50 px-6 py-4">
        <p className="text-sm tabular-nums text-ink-muted">
          {hours.length === 0 ? "Select one or more hours" : `${hours.length} hour${hours.length === 1 ? "" : "s"} · ${hours.length * 4} seats`}
        </p>
        <m.button
          type="submit"
          whileTap={{ scale: 0.97 }}
          disabled={checking || !date || hours.length === 0 || !campusId || blockedByMeetLink}
          className="rounded-lg bg-primary px-5 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-accent disabled:cursor-not-allowed disabled:opacity-40"
        >
          {checking ? "Checking…" : "Release Slots"}
        </m.button>
      </div>

      <AnimatePresence>
        {preview && (
          <ConfirmModal
            key="preview"
            title="Release these slots?"
            confirmLabel="Release"
            onConfirm={handleRelease}
            onClose={() => setPreview(null)}
          >
            <dl className="mt-4 grid grid-cols-2 gap-2 text-sm">
              {[
                ["Date", formatVivaDate(`${preview.date}T12:00:00+05:30`)],
                ["Campus", preview.campusName],
                ["Instructor", preview.instructorName],
                ["New slots", `${preview.slotsToCreate} · ${preview.seatsToCreate} seats`],
              ].map(([label, value]) => (
                <div key={label} className="rounded-xl bg-surface-subtle px-3 py-2">
                  <dt className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">{label}</dt>
                  <dd className="mt-0.5 font-semibold text-ink">{value}</dd>
                </div>
              ))}
            </dl>
            {preview.alreadyExisting > 0 && (
              <p className="mt-3 text-xs text-ink-muted">{preview.alreadyExisting} already exist and will be skipped.</p>
            )}
          </ConfirmModal>
        )}
      </AnimatePresence>
    </form>
  );
}

function SeatTile({ seat, slot, isAdmin, canManage, onEvaluate, onReschedule, onCancel }) {
  const booking = seat.booking;
  const student = booking?.student;
  return (
    <div className={`flex flex-col gap-2 rounded-xl p-3 ${booking ? "bg-white ring-1 ring-inset ring-surface-border/80" : "bg-surface-subtle/70"}`}>
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold tabular-nums text-ink-muted">{formatVivaTime(seat.startAt)}</span>
        {booking?.attendance === "present" && <IconCheck className="h-3.5 w-3.5 text-success" />}
        {booking?.attendance === "absent" && <IconX className="h-3.5 w-3.5 text-danger" />}
      </div>
      {booking ? (
        <>
          <button
            type="button"
            disabled={!student}
            onClick={() => student && onEvaluate(student.id)}
            className="flex min-w-0 items-center gap-2 text-left"
            title="Open viva report"
          >
            <VivaAvatar name={student?.name || "?"} size="sm" />
            <span className="min-w-0">
              <span className="block truncate text-sm font-medium text-ink hover:text-accent">{student?.name || "Removed student"}</span>
              <span className="block text-[11px] tabular-nums text-ink-muted">{student?.urn}</span>
            </span>
          </button>
          <div className="flex flex-wrap gap-1">
            {student && (
              <button
                type="button"
                onClick={() => onEvaluate(student.id)}
                className="inline-flex items-center gap-1 rounded-md bg-accent/[0.07] px-1.5 py-1 text-[11px] font-medium text-accent transition-colors hover:bg-accent hover:text-white"
              >
                <IconReport className="h-3 w-3" />
                Report
              </button>
            )}
            {isAdmin && (
              <button
                type="button"
                onClick={() => onReschedule({ ...booking, startAt: seat.startAt, instructorName: slot.instructor?.name }, slot.campus.id)}
                className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[11px] font-medium text-accent transition-colors hover:bg-accent/[0.07]"
              >
                <IconMove className="h-3 w-3" />
                Move
              </button>
            )}
            {canManage && (
              <button
                type="button"
                onClick={() => onCancel(booking, seat)}
                className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[11px] font-medium text-danger transition-colors hover:bg-danger/[0.06]"
              >
                <IconX className="h-3 w-3" />
                Cancel
              </button>
            )}
          </div>
        </>
      ) : (
        <span className="py-2 text-sm text-ink-muted/70">Open</span>
      )}
    </div>
  );
}

function CapacityBar({ booked, total }) {
  return (
    <span className="flex items-center gap-2 text-xs tabular-nums text-ink-muted">
      <span className="flex gap-0.5" aria-hidden="true">
        {Array.from({ length: total }, (_, index) => (
          <m.span
            key={index}
            initial={false}
            animate={{ backgroundColor: index < booked ? "#174473" : "#D9E2EC" }}
            className="h-1.5 w-4 rounded-full"
          />
        ))}
      </span>
      {booked}/{total} booked
    </span>
  );
}

const SCOPE_OPTIONS = [
  { value: "mine", label: "My slots" },
  { value: "all", label: "All" },
];

const PERIOD_OPTIONS = [
  { value: "upcoming", label: "Upcoming" },
  { value: "past", label: "Past" },
];

const PAST_DEFAULT_DAYS = 30;

function daysAgoKey(days) {
  return todayDateKey(new Date(Date.now() - days * 24 * 60 * 60 * 1000));
}

function VivaSlotsTab({ isAdmin, currentUserId, campuses, instructors, hasMeetLink, onEvaluate }) {
  const { showToast } = useToast();
  const [slots, setSlots] = useState(null);
  const [error, setError] = useState(null);
  const [campusFilter, setCampusFilter] = useState("");
  const [scope, setScope] = useState(isAdmin ? "all" : "mine");
  const [period, setPeriod] = useState("upcoming");
  const [pastFrom, setPastFrom] = useState(() => daysAgoKey(PAST_DEFAULT_DAYS));
  const [pastTo, setPastTo] = useState(() => todayDateKey());
  const [pending, setPending] = useState(null);
  const [rescheduling, setRescheduling] = useState(null);

  const isPast = period === "past";
  // Upcoming leaves from/to unset so the server applies its default window.
  const filters = useMemo(
    () => ({
      campusId: campusFilter || undefined,
      instructorId: scope === "mine" ? currentUserId : undefined,
      from: isPast ? pastFrom : undefined,
      to: isPast ? pastTo : undefined,
    }),
    [campusFilter, scope, currentUserId, isPast, pastFrom, pastTo]
  );

  const load = useCallback(() => {
    setError(null);
    return listVivaSlots(filters)
      .then((data) => setSlots(data.slots))
      .catch((err) => setError(err.message));
  }, [filters]);

  // Clear the list when the filters change so an old range never shows under a new heading.
  useEffect(() => {
    setSlots(null);
    load();
  }, [load]);

  const days = useMemo(() => {
    const byDay = new Map();
    for (const slot of slots || []) {
      const key = vivaDateKey(slot.startAt);
      if (!byDay.has(key)) byDay.set(key, { key, label: formatVivaDate(slot.startAt), slots: [] });
      byDay.get(key).slots.push(slot);
    }
    const list = [...byDay.values()];
    // Past sessions read newest first; upcoming ones soonest first.
    if (isPast) {
      list.reverse();
      for (const day of list) day.slots.reverse();
    }
    return list;
  }, [slots, isPast]);

  async function handleExport() {
    try {
      const data = await exportVivaSchedule(filters);
      downloadCsv(
        isPast ? `viva-schedule-${pastFrom}-to-${pastTo}.csv` : `viva-schedule-${todayDateKey()}.csv`,
        ["Date", "Time (IST)", "Campus", "Instructor", "Student", "URN", "Email", "Attendance"],
        data.rows.map((row) => [
          formatVivaDate(row.startAt),
          formatVivaTime(row.startAt),
          row.campus,
          row.instructor,
          row.studentName,
          row.urn,
          row.email,
          row.attendance,
        ])
      );
    } catch (err) {
      showToast(err.message, "danger");
    }
  }

  return (
    <div className="flex flex-col gap-8">
      <ReleaseForm
        isAdmin={isAdmin}
        currentUserId={currentUserId}
        campuses={campuses}
        instructors={instructors}
        hasMeetLink={hasMeetLink}
        onReleased={load}
      />

      <section>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-[15px] font-semibold tracking-tight text-ink">{isPast ? "Past slots" : "Upcoming slots"}</h3>
            <p className="text-xs text-ink-muted">
              {isPast ? `${formatVivaDate(`${pastFrom}T12:00:00+05:30`)} – ${formatVivaDate(`${pastTo}T12:00:00+05:30`)}` : "Next 14 days"}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Segmented options={PERIOD_OPTIONS} value={period} onChange={setPeriod} ariaLabel="Upcoming or past slots" size="sm" />
            <Segmented options={SCOPE_OPTIONS} value={scope} onChange={setScope} ariaLabel="Whose slots" size="sm" />
            <label className="sr-only" htmlFor="slotCampusFilter">
              Campus
            </label>
            <select
              id="slotCampusFilter"
              value={campusFilter}
              onChange={(event) => setCampusFilter(event.target.value)}
              className="rounded-lg border border-surface-border bg-white px-2.5 py-1.5 text-xs text-ink outline-none focus:border-accent"
            >
              <option value="">All campuses</option>
              {campuses.map((campus) => (
                <option key={campus.id} value={campus.id}>
                  {campus.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleExport}
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-ink-muted ring-1 ring-inset ring-surface-border transition-colors hover:bg-white hover:text-ink"
            >
              <IconDownload className="h-3.5 w-3.5" />
              Export CSV
            </button>
          </div>
        </div>

        {isPast && (
          <div className="mt-3 flex flex-wrap items-end gap-3">
            <label className="block">
              <span className="text-[11px] font-medium text-ink-muted">From</span>
              <input
                type="date"
                value={pastFrom}
                max={pastTo}
                onChange={(event) => event.target.value && setPastFrom(event.target.value)}
                className="mt-1 block rounded-lg border border-surface-border bg-white px-2.5 py-1.5 text-xs text-ink outline-none focus:border-accent"
              />
            </label>
            <label className="block">
              <span className="text-[11px] font-medium text-ink-muted">To</span>
              <input
                type="date"
                value={pastTo}
                min={pastFrom}
                max={todayDateKey()}
                onChange={(event) => event.target.value && setPastTo(event.target.value)}
                className="mt-1 block rounded-lg border border-surface-border bg-white px-2.5 py-1.5 text-xs text-ink outline-none focus:border-accent"
              />
            </label>
          </div>
        )}

        <div className="mt-4">
          {error && <p className="rounded-2xl bg-danger/5 px-4 py-3 text-sm text-danger">Unable to load viva slots. Please try again.</p>}
          {!error && !slots && <div className="h-40 animate-pulse rounded-2xl bg-surface-light/60" aria-label="Loading viva slots" />}
          {slots && slots.length === 0 && (
            <div className="flex flex-col items-center rounded-2xl border border-dashed border-surface-border bg-white/60 px-6 py-10 text-center">
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-surface-light text-primary">
                <IconCalendar className="h-5 w-5" />
              </span>
              <p className="mt-3 text-sm font-medium text-ink">{isPast ? "No slots in this date range" : "No slots in the next 14 days"}</p>
              <p className="mt-1 text-xs text-ink-muted">{isPast ? "Try a wider date range." : "Released slots appear here."}</p>
            </div>
          )}
          <div className="flex flex-col gap-8">
            {days.map((day) => (
              <div key={day.key}>
                <h4 className="sticky top-[72px] z-10 -mx-1 mb-3 bg-surface-subtle/90 px-1 py-1 text-xs font-semibold uppercase tracking-wider text-ink-muted backdrop-blur">
                  {day.label}
                </h4>
                <m.ul variants={listStagger} initial="initial" animate="animate" className="flex flex-col gap-3">
                  {day.slots.map((slot, index) => {
                    const canManage = isAdmin || slot.instructor?.id === currentUserId;
                    return (
                      <m.li key={slot.id} layout custom={index} variants={listItem} className="rounded-2xl border border-surface-border/70 bg-white p-4 shadow-card">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="flex items-center gap-3">
                            <VivaAvatar name={slot.instructor?.name || "?"} />
                            <div>
                              <p className="text-sm font-semibold text-ink">
                                {formatVivaTime(slot.startAt)} – {formatVivaTime(slot.endAt)}
                                <span className="ml-2 rounded-md bg-surface-light px-1.5 py-0.5 text-[11px] font-medium text-primary">{slot.campus?.name}</span>
                              </p>
                              <p className="text-xs text-ink-muted">{slot.instructor?.name || "Removed instructor"}</p>
                            </div>
                          </div>
                          <div className="flex items-center gap-3">
                            <CapacityBar booked={slot.bookedCount} total={slot.seats.length} />
                            {canManage && slot.bookedCount === 0 && (
                              <button
                                type="button"
                                onClick={() => setPending({ type: "delete", slot })}
                                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-danger transition-colors hover:bg-danger/[0.06]"
                              >
                                <IconTrash className="h-3.5 w-3.5" />
                                Delete
                              </button>
                            )}
                          </div>
                        </div>
                        <div className="mt-3 grid grid-cols-2 gap-2 lg:grid-cols-4">
                          {slot.seats.map((seat) => (
                            <SeatTile
                              key={seat.seatIndex}
                              seat={seat}
                              slot={slot}
                              isAdmin={isAdmin}
                              canManage={canManage}
                              onEvaluate={onEvaluate}
                              onReschedule={(booking, campusId) => setRescheduling({ booking, campusId })}
                              onCancel={(booking, s) => setPending({ type: "cancel", booking, seat: s })}
                            />
                          ))}
                        </div>
                      </m.li>
                    );
                  })}
                </m.ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      <AnimatePresence>
        {pending?.type === "delete" && (
          <ConfirmModal
            key="delete"
            title="Delete this slot?"
            message={`${formatVivaDate(pending.slot.startAt)}, ${formatVivaTime(pending.slot.startAt)} – ${formatVivaTime(pending.slot.endAt)} IST will no longer be bookable.`}
            confirmLabel="Delete slot"
            tone="danger"
            onConfirm={async () => {
              await deleteVivaSlot(pending.slot.id);
              setPending(null);
              showToast("Slot deleted.");
              load();
            }}
            onClose={() => setPending(null)}
          />
        )}
        {pending?.type === "cancel" && (
          <ConfirmModal
            key="cancel"
            title="Cancel this booking?"
            message={`${pending.booking.student?.name || "The student"} will lose the ${formatVivaTime(pending.seat.startAt)} IST seat, see a notice, and can book again.`}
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
    </div>
  );
}

export default VivaSlotsTab;
