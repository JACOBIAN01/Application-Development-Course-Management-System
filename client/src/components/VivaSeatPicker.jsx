import { useMemo, useState } from "react";
import { AnimatePresence, m } from "framer-motion";
import { formatVivaTime, vivaDateKey } from "../utils/vivaTime";
import { SPRING, listItem, listStagger } from "./VivaMotion";
import VivaAvatar from "./VivaAvatar";
import { IconCalendar } from "./VivaIcons";

const TIMEZONE = "Asia/Kolkata";
const weekday = new Intl.DateTimeFormat("en-IN", { timeZone: TIMEZONE, weekday: "short" });
const dayNumber = new Intl.DateTimeFormat("en-IN", { timeZone: TIMEZONE, day: "numeric" });
const month = new Intl.DateTimeFormat("en-IN", { timeZone: TIMEZONE, month: "short" });

const SEAT_STATE_LABEL = { booked: "Taken", closed: "Closed" };

function CapacityDots({ seats }) {
  return (
    <span className="flex items-center gap-1" aria-hidden="true">
      {seats.map((seat) => (
        <span key={seat.seatIndex} className={`h-1.5 w-1.5 rounded-full ${seat.state === "free" ? "bg-accent" : "bg-surface-border"}`} />
      ))}
    </span>
  );
}

// One screen: pick a day, then a free 15-minute seat under an
// instructor-hour. Used by students booking and by admins rescheduling.
function VivaSeatPicker({ slots, onPick, emptyMessage = "No viva slots are available right now." }) {
  const days = useMemo(() => {
    const byDay = new Map();
    for (const slot of slots) {
      const key = vivaDateKey(slot.startAt);
      if (!byDay.has(key)) byDay.set(key, { key, date: slot.startAt, slots: [] });
      byDay.get(key).slots.push(slot);
    }
    return [...byDay.values()];
  }, [slots]);

  const [selectedDay, setSelectedDay] = useState(null);
  const activeDay = days.find((day) => day.key === selectedDay) || days[0];

  if (days.length === 0) {
    return (
      <div className="flex flex-col items-center rounded-2xl border border-dashed border-surface-border bg-white px-6 py-12 text-center">
        <span className="flex h-11 w-11 items-center justify-center rounded-full bg-surface-light text-primary">
          <IconCalendar className="h-5 w-5" />
        </span>
        <p className="mt-3 text-sm font-medium text-ink">{emptyMessage}</p>
        <p className="mt-1 text-xs text-ink-muted">New times appear here as soon as instructors release them.</p>
      </div>
    );
  }

  return (
    <div>
      <div role="tablist" aria-label="Viva days" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
        {days.map((day) => {
          const isActive = day.key === activeDay.key;
          const free = day.slots.reduce((sum, slot) => sum + slot.freeCount, 0);
          return (
            <button
              key={day.key}
              type="button"
              role="tab"
              aria-selected={isActive}
              aria-label={`${weekday.format(new Date(day.date))} ${dayNumber.format(new Date(day.date))} ${month.format(new Date(day.date))}, ${free} free`}
              onClick={() => setSelectedDay(day.key)}
              className="relative flex w-[72px] shrink-0 flex-col items-center rounded-xl px-2 py-2.5 outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              {isActive && (
                <m.span layoutId="viva-day" transition={SPRING} className="absolute inset-0 rounded-xl bg-primary shadow-[0_8px_20px_-10px_rgba(23,68,115,0.8)]" />
              )}
              {!isActive && <span className="absolute inset-0 rounded-xl border border-surface-border/80 bg-white transition-colors hover:border-accent/40" />}
              <span className={`relative text-[11px] font-medium uppercase tracking-wide ${isActive ? "text-white/70" : "text-ink-muted"}`}>
                {weekday.format(new Date(day.date))}
              </span>
              <span className={`relative text-xl font-semibold tabular-nums leading-tight ${isActive ? "text-white" : "text-ink"}`}>
                {dayNumber.format(new Date(day.date))}
              </span>
              <span className={`relative text-[11px] ${isActive ? "text-white/70" : "text-ink-muted"}`}>
                {free > 0 ? `${free} free` : "Full"}
              </span>
            </button>
          );
        })}
      </div>

      <AnimatePresence mode="wait" initial={false}>
        <m.ul
          key={activeDay.key}
          variants={listStagger}
          initial="initial"
          animate="animate"
          exit={{ opacity: 0, transition: { duration: 0.12 } }}
          className="mt-4 flex flex-col gap-3"
        >
          {activeDay.slots.map((slot, index) => (
            <m.li key={slot.id} custom={index} variants={listItem} className="rounded-2xl border border-surface-border/70 bg-white p-4 shadow-card">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <VivaAvatar name={slot.instructorName} />
                  <div>
                    <p className="text-sm font-semibold text-ink">{slot.instructorName}</p>
                    <p className="text-xs tabular-nums text-ink-muted">
                      {formatVivaTime(slot.startAt)} – {formatVivaTime(slot.endAt)} IST
                    </p>
                  </div>
                </div>
                <span className="flex items-center gap-2 text-xs text-ink-muted">
                  <CapacityDots seats={slot.seats} />
                  {slot.freeCount} of {slot.seats.length} open
                </span>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {slot.seats.map((seat) => {
                  const isFree = seat.state === "free";
                  return (
                    <m.button
                      key={seat.seatIndex}
                      type="button"
                      disabled={!isFree}
                      onClick={() => onPick(slot, seat)}
                      whileHover={isFree ? { y: -1 } : undefined}
                      whileTap={isFree ? { scale: 0.97 } : undefined}
                      aria-label={`${formatVivaTime(seat.startAt)} with ${slot.instructorName}${isFree ? "" : `, ${SEAT_STATE_LABEL[seat.state]}`}`}
                      className={`rounded-xl px-2 py-2.5 text-center outline-none transition-colors focus-visible:ring-2 focus-visible:ring-accent ${
                        isFree
                          ? "bg-accent/[0.07] text-primary ring-1 ring-inset ring-accent/25 hover:bg-accent hover:text-white"
                          : "cursor-not-allowed bg-surface-subtle text-ink-muted/70"
                      }`}
                    >
                      <span className="block text-sm font-semibold tabular-nums">{formatVivaTime(seat.startAt)}</span>
                      <span className="block text-[11px] opacity-80">{isFree ? "15 min" : SEAT_STATE_LABEL[seat.state]}</span>
                    </m.button>
                  );
                })}
              </div>
            </m.li>
          ))}
        </m.ul>
      </AnimatePresence>
    </div>
  );
}

export default VivaSeatPicker;
