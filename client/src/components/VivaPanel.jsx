import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, m } from "framer-motion";
import { bookVivaSeat, dismissVivaNotice, listAvailableVivaSlots } from "../api/viva";
import { useServerClock, useViva } from "../context/VivaContext";
import { useToast } from "../context/ToastContext";
import { formatCountdown, formatVivaDate, formatVivaRange, formatVivaTime, googleCalendarUrl } from "../utils/vivaTime";
import VivaSeatPicker from "./VivaSeatPicker";
import VivaJoinButton, { joinInfoText } from "./VivaJoinButton";
import { MotionModal, SwapPresence, VivaMotionProvider, fadeUp } from "./VivaMotion";
import { IconCalendar, IconClock, IconUser, IconX } from "./VivaIcons";
import VivaAvatar from "./VivaAvatar";
import InfoTip from "./InfoTip";

const SEAT_MS = 15 * 60000;
const TIMEZONE = "Asia/Kolkata";
const monthShort = new Intl.DateTimeFormat("en-IN", { timeZone: TIMEZONE, month: "short" });
const dayNum = new Intl.DateTimeFormat("en-IN", { timeZone: TIMEZONE, day: "numeric" });
const weekdayLong = new Intl.DateTimeFormat("en-IN", { timeZone: TIMEZONE, weekday: "long" });

function seatEnd(startAt) {
  return new Date(new Date(startAt).getTime() + SEAT_MS);
}

function noticeText(notice) {
  if (notice.type === "rescheduled") {
    return `Your viva was moved to ${formatVivaDate(notice.to)}, ${formatVivaRange(notice.to, seatEnd(notice.to))} by an administrator.`;
  }
  if (notice.reason === "campus-changed") {
    return "Your viva booking was cancelled because your campus changed. Please book a new time.";
  }
  return "Your viva booking was cancelled by your instructor or an administrator. Please book a new time.";
}

function NoticeBanner({ notice, onDismiss }) {
  return (
    <m.div
      layout
      variants={fadeUp}
      initial="initial"
      animate="animate"
      exit={{ opacity: 0, height: 0, marginBottom: 0, transition: { duration: 0.2 } }}
      className="mb-5 flex items-start gap-3 overflow-hidden rounded-2xl border border-warning/25 bg-warning/[0.07] px-4 py-3"
    >
      <span className="mt-0.5 h-2 w-2 shrink-0 rounded-full bg-warning" aria-hidden="true" />
      <p className="flex-1 text-sm text-ink">{noticeText(notice)}</p>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss notice"
        className="rounded-full p-1 text-ink-muted transition-colors hover:bg-warning/10 hover:text-ink"
      >
        <IconX className="h-3.5 w-3.5" />
      </button>
    </m.div>
  );
}

function DateTile({ date }) {
  return (
    <div className="flex w-20 shrink-0 flex-col items-center overflow-hidden rounded-2xl bg-white ring-1 ring-inset ring-surface-border/80">
      <span className="w-full bg-primary py-1 text-center text-[11px] font-semibold uppercase tracking-wider text-white">
        {monthShort.format(new Date(date))}
      </span>
      <span className="py-2 text-3xl font-semibold tabular-nums leading-none text-ink">{dayNum.format(new Date(date))}</span>
    </div>
  );
}

function BookedSummary({ booking }) {
  const now = useServerClock();
  const startMs = new Date(booking.startAt).getTime();

  return (
    <m.div variants={fadeUp} initial="initial" animate="animate" className="overflow-hidden rounded-2xl border border-surface-border/70 bg-white shadow-card">
      <div className="flex flex-col gap-5 p-6 sm:flex-row sm:items-center">
        <DateTile date={booking.startAt} />
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-success">Booked</p>
          <p className="mt-1 text-xl font-semibold tracking-tight text-ink">{weekdayLong.format(new Date(booking.startAt))}</p>
          <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1.5 text-sm text-ink-muted">
            <span className="flex items-center gap-1.5">
              <IconClock className="h-4 w-4" />
              <span className="tabular-nums">{formatVivaRange(booking.startAt, booking.endAt)}</span>
            </span>
            <span className="flex items-center gap-1.5">
              <IconUser className="h-4 w-4" />
              {booking.instructorName}
            </span>
          </div>
        </div>
        {now < startMs && (
          <div className="rounded-xl bg-surface-subtle px-4 py-3 text-center sm:text-right">
            <p className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">Starts</p>
            <p className="text-lg font-semibold tabular-nums text-ink">{formatCountdown(startMs - now)}</p>
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-3 border-t border-surface-border/70 bg-surface-subtle/60 px-6 py-4">
        <VivaJoinButton booking={booking} size="md" />
        <InfoTip label="About the Join button" text={joinInfoText(booking)} />
        <a
          href={googleCalendarUrl(booking)}
          target="_blank"
          rel="noopener noreferrer"
          className="ml-auto inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-sm font-medium text-accent transition-colors hover:bg-accent/[0.07]"
        >
          <IconCalendar className="h-4 w-4" />
          Add to Google Calendar
        </a>
        <p className="w-full text-xs text-ink-muted">Only an administrator can change this booking.</p>
      </div>
    </m.div>
  );
}

function SkeletonSlots() {
  return (
    <div className="flex flex-col gap-3" aria-hidden="true">
      {[0, 1].map((key) => (
        <div key={key} className="h-32 animate-pulse rounded-2xl bg-surface-light/60" />
      ))}
    </div>
  );
}

function PanelContent() {
  const { status, refresh } = useViva();
  const { showToast } = useToast();
  const [slots, setSlots] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [picked, setPicked] = useState(null);
  const [booking, setBooking] = useState(false);
  const [bookError, setBookError] = useState(null);

  const hasBooking = Boolean(status?.booking);

  const loadSlots = useCallback(() => {
    setLoadError(null);
    return listAvailableVivaSlots()
      .then((data) => setSlots(data.slots))
      .catch((err) => setLoadError(err.message));
  }, []);

  useEffect(() => {
    if (status?.eligible && !hasBooking) {
      loadSlots();
    }
  }, [status?.eligible, hasBooking, loadSlots]);

  async function handleDismiss() {
    await dismissVivaNotice().catch(() => {});
    refresh().catch(() => {});
  }

  async function handleConfirm() {
    setBooking(true);
    setBookError(null);
    try {
      await bookVivaSeat(picked.slot.id, picked.seat.seatIndex);
      await refresh();
      setPicked(null);
      showToast("Viva slot booked.");
    } catch (err) {
      setBookError(err.message);
      loadSlots();
    } finally {
      setBooking(false);
    }
  }

  let body;
  let bodyKey;
  if (!status) {
    body = <SkeletonSlots />;
    bodyKey = "loading";
  } else if (hasBooking) {
    body = <BookedSummary booking={status.booking} />;
    bodyKey = "booked";
  } else if (loadError) {
    body = <p className="rounded-2xl bg-danger/5 px-4 py-3 text-sm text-danger">Unable to load viva slots. Please try again.</p>;
    bodyKey = "error";
  } else if (!slots) {
    body = <SkeletonSlots />;
    bodyKey = "loading";
  } else {
    body = <VivaSeatPicker slots={slots} onPick={(slot, seat) => setPicked({ slot, seat })} />;
    bodyKey = "picker";
  }

  return (
    <section aria-labelledby="your-viva-title">
      <header className="mb-5">
        <h3 id="your-viva-title" className="text-[22px] font-semibold tracking-tight text-ink">
          Your Viva
        </h3>
        <p className="mt-1 text-sm text-ink-muted">
          {hasBooking
            ? "You're all set. Join from here or from the badge at the top of the page."
            : "Choose one 15-minute time. All times are IST, and booking closes 1 hour before each time."}
        </p>
      </header>

      <AnimatePresence initial={false}>
        {status?.notice && <NoticeBanner key="notice" notice={status.notice} onDismiss={handleDismiss} />}
      </AnimatePresence>

      <SwapPresence swapKey={bodyKey}>{body}</SwapPresence>

      <AnimatePresence>
        {picked && (
          <MotionModal key="confirm" ariaLabel="Confirm viva booking" onClose={() => !booking && setPicked(null)}>
            <div className="flex items-center gap-3">
              <VivaAvatar name={picked.slot.instructorName} size="lg" />
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-ink-muted">Confirm your viva</p>
                <p className="text-[17px] font-semibold tracking-tight text-ink">{picked.slot.instructorName}</p>
              </div>
            </div>
            <dl className="mt-5 grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-surface-subtle px-3 py-2.5">
                <dt className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">Date</dt>
                <dd className="mt-0.5 text-sm font-semibold text-ink">{formatVivaDate(picked.seat.startAt)}</dd>
              </div>
              <div className="rounded-xl bg-surface-subtle px-3 py-2.5">
                <dt className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">Time (IST)</dt>
                <dd className="mt-0.5 text-sm font-semibold tabular-nums text-ink">
                  {formatVivaTime(picked.seat.startAt)} – {formatVivaTime(seatEnd(picked.seat.startAt))}
                </dd>
              </div>
            </dl>
            <p className="mt-4 text-xs leading-relaxed text-ink-muted">
              You can't change this yourself after booking. Only an administrator can.
            </p>
            {bookError && <p className="mt-3 rounded-lg bg-danger/5 px-3 py-2 text-sm text-danger">{bookError}</p>}
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPicked(null)}
                disabled={booking}
                className="rounded-lg px-4 py-2 text-sm font-medium text-ink-muted transition-colors hover:bg-surface-light hover:text-ink"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirm}
                disabled={booking}
                className="rounded-lg bg-primary px-5 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-accent disabled:opacity-60"
              >
                {booking ? "Booking…" : `Book ${formatVivaTime(picked.seat.startAt)}`}
              </button>
            </div>
          </MotionModal>
        )}
      </AnimatePresence>
    </section>
  );
}

function VivaPanel() {
  return (
    <VivaMotionProvider>
      <PanelContent />
    </VivaMotionProvider>
  );
}

export default VivaPanel;
