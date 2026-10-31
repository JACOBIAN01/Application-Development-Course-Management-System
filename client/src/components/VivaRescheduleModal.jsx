import { useEffect, useState } from "react";
import { AnimatePresence, m } from "framer-motion";
import { listFreeVivaSeats, rescheduleVivaBooking } from "../api/viva";
import { useToast } from "../context/ToastContext";
import { formatVivaDate, formatVivaTime } from "../utils/vivaTime";
import { MotionModal, fadeUp } from "./VivaMotion";
import VivaSeatPicker from "./VivaSeatPicker";
import { IconArrowRight } from "./VivaIcons";

function TimeCard({ label, date, instructor, highlight }) {
  return (
    <div className={`flex-1 rounded-xl px-3 py-2.5 ${highlight ? "bg-accent/[0.07] ring-1 ring-inset ring-accent/25" : "bg-surface-subtle"}`}>
      <p className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">{label}</p>
      <p className="mt-0.5 text-sm font-semibold tabular-nums text-ink">
        {formatVivaDate(date)}, {formatVivaTime(date)}
      </p>
      {instructor && <p className="text-xs text-ink-muted">{instructor}</p>}
    </div>
  );
}

// Admin: move a booked student to any free seat in their campus.
// Render inside <AnimatePresence>.
function VivaRescheduleModal({ booking, campusId, onClose, onDone }) {
  const { showToast } = useToast();
  const [slots, setSlots] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [picked, setPicked] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    listFreeVivaSeats(campusId)
      .then((data) => setSlots(data.slots))
      .catch((err) => setLoadError(err.message));
  }, [campusId]);

  async function handleConfirm() {
    setSaving(true);
    setError(null);
    try {
      await rescheduleVivaBooking(booking.id, picked.slot.id, picked.seat.seatIndex);
      showToast("Viva rescheduled.");
      onDone();
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  }

  return (
    <MotionModal ariaLabel="Reschedule viva" onClose={() => !saving && onClose()} maxWidthClassName="max-w-2xl">
      <h2 className="text-[17px] font-semibold tracking-tight text-ink">Reschedule {booking.student?.name}</h2>
      <p className="mt-1 text-sm text-ink-muted">Pick any open time in the student's campus. They'll see a notice of the change.</p>

      <div className="mt-4 flex items-center gap-2">
        <TimeCard label="Current" date={booking.startAt} instructor={booking.instructorName} />
        <IconArrowRight className="h-4 w-4 shrink-0 text-ink-muted" />
        {picked ? (
          <TimeCard label="New" date={picked.seat.startAt} instructor={picked.slot.instructorName} highlight />
        ) : (
          <div className="flex-1 rounded-xl border border-dashed border-surface-border px-3 py-2.5 text-sm text-ink-muted">Choose below</div>
        )}
      </div>

      <AnimatePresence mode="wait" initial={false}>
        {picked ? (
          <m.div key="confirm" variants={fadeUp} initial="initial" animate="animate" exit="exit" className="mt-5">
            {error && <p className="mb-3 rounded-lg bg-danger/5 px-3 py-2 text-sm text-danger">{error}</p>}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPicked(null)}
                disabled={saving}
                className="rounded-lg px-4 py-2 text-sm font-medium text-ink-muted transition-colors hover:bg-surface-light hover:text-ink"
              >
                Pick another time
              </button>
              <button
                type="button"
                onClick={handleConfirm}
                disabled={saving}
                className="rounded-lg bg-primary px-5 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-accent disabled:opacity-60"
              >
                {saving ? "Moving…" : "Move booking"}
              </button>
            </div>
          </m.div>
        ) : (
          <m.div key="pick" variants={fadeUp} initial="initial" animate="animate" exit="exit" className="mt-5">
            {loadError && <p className="rounded-lg bg-danger/5 px-3 py-2 text-sm text-danger">Unable to load open times. Please try again.</p>}
            {!loadError && !slots && <div className="h-40 animate-pulse rounded-2xl bg-surface-light/60" aria-label="Loading open times" />}
            {slots && <VivaSeatPicker slots={slots} onPick={(slot, seat) => setPicked({ slot, seat })} emptyMessage="No open times for this campus." />}
            <div className="mt-5 flex justify-end">
              <button type="button" onClick={onClose} className="rounded-lg px-4 py-2 text-sm font-medium text-ink-muted transition-colors hover:bg-surface-light hover:text-ink">
                Close
              </button>
            </div>
          </m.div>
        )}
      </AnimatePresence>
    </MotionModal>
  );
}

export default VivaRescheduleModal;
