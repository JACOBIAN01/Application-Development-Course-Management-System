import { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence, m } from "framer-motion";
import { getVivaAgenda } from "../api/viva";
import { listStudents } from "../api/students";
import { formatVivaDate, formatVivaTime } from "../utils/vivaTime";
import VivaStudentReport from "./VivaStudentReport";
import VivaAvatar from "./VivaAvatar";
import { SPRING, SwapPresence, listItem, listStagger } from "./VivaMotion";
import { IconCheck, IconRefresh, IconSearch, IconSun, IconX } from "./VivaIcons";

function AttendanceMark({ value }) {
  if (value === "present") return <IconCheck className="h-3.5 w-3.5 text-success" />;
  if (value === "absent") return <IconX className="h-3.5 w-3.5 text-danger" />;
  return null;
}

function AgendaRow({ seat, index, selected, onSelect }) {
  const student = seat.booking?.student;
  const past = !seat.isNow && new Date(seat.endAt) < new Date();

  const marker = (
    <span className="relative flex w-3 shrink-0 justify-center self-stretch" aria-hidden="true">
      <span className="absolute inset-y-0 w-px bg-surface-border" />
      <span
        className={`relative mt-[18px] h-2.5 w-2.5 rounded-full ring-4 ring-white ${
          seat.isNow ? "bg-accent" : student ? (past ? "bg-ink-muted/40" : "bg-primary") : "bg-surface-border"
        }`}
      />
    </span>
  );

  const body = (
    <>
      <span className={`w-16 shrink-0 pt-3 text-xs font-medium tabular-nums ${seat.isNow ? "text-accent" : "text-ink-muted"}`}>
        {formatVivaTime(seat.startAt)}
      </span>
      {marker}
      <span className="flex min-w-0 flex-1 items-center gap-2.5 py-2 pl-2 pr-3">
        {student ? (
          <>
            <VivaAvatar name={student.name} size="sm" />
            <span className="min-w-0 flex-1">
              <span className={`block truncate text-sm font-medium ${past ? "text-ink-muted" : "text-ink"}`}>{student.name}</span>
              <span className="flex items-center gap-1.5 text-[11px] tabular-nums text-ink-muted">
                {student.urn}
                {seat.mark !== null && <span className="rounded bg-surface-light px-1 font-semibold text-primary">{seat.mark}/10</span>}
              </span>
            </span>
            <AttendanceMark value={seat.booking.attendance} />
          </>
        ) : (
          <span className="py-1.5 text-sm text-ink-muted/70">Open</span>
        )}
        {(seat.isNow || seat.isNext) && (
          <span
            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${
              seat.isNow ? "bg-accent text-white" : "bg-surface-light text-primary"
            }`}
          >
            {seat.isNow ? "Now" : "Next"}
          </span>
        )}
      </span>
    </>
  );

  if (!student) {
    return (
      <m.li custom={index} variants={listItem} className="flex px-2">
        {body}
      </m.li>
    );
  }

  return (
    <m.li custom={index} variants={listItem} className="px-2">
      <button
        type="button"
        onClick={() => onSelect(student.id)}
        aria-current={selected ? "true" : undefined}
        className="relative flex w-full rounded-xl text-left outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        {selected && <m.span layoutId="agenda-selected" transition={SPRING} className="absolute inset-0 rounded-xl bg-accent/[0.07] ring-1 ring-inset ring-accent/20" />}
        {!selected && <span className="absolute inset-0 rounded-xl transition-colors hover:bg-surface-subtle" />}
        <span className="relative flex w-full">{body}</span>
      </button>
    </m.li>
  );
}

function VivaTodayTab({ isAdmin, instructors, currentUserId, selectedStudentId, onSelectStudent }) {
  const [instructorId, setInstructorId] = useState(currentUserId);
  const [agenda, setAgenda] = useState(null);
  const [error, setError] = useState(null);
  const [students, setStudents] = useState(null);
  const [query, setQuery] = useState("");

  const loadAgenda = useCallback(() => {
    setError(null);
    return getVivaAgenda(instructorId === currentUserId ? undefined : instructorId)
      .then((data) => setAgenda(data.agenda))
      .catch((err) => setError(err.message));
  }, [instructorId, currentUserId]);

  useEffect(() => {
    setAgenda(null);
    loadAgenda();
  }, [loadAgenda]);

  useEffect(() => {
    listStudents()
      .then((data) => setStudents(data.students))
      .catch(() => setStudents([]));
  }, []);

  const matches = useMemo(() => {
    const text = query.trim().toLowerCase();
    if (!text || !students) return [];
    return students
      .filter(
        (student) =>
          student.name.toLowerCase().includes(text) ||
          student.email.toLowerCase().includes(text) ||
          (student.urn || "").toLowerCase().includes(text)
      )
      .slice(0, 8);
  }, [query, students]);

  const bookedCount = agenda?.seats.filter((seat) => seat.booking).length ?? 0;

  return (
    <div className="grid gap-6 lg:grid-cols-[360px_minmax(0,1fr)]">
      <aside className="flex flex-col gap-4 lg:sticky lg:top-24 lg:self-start">
        <div className="relative">
          <label htmlFor="vivaStudentSearch" className="sr-only">
            Find any student
          </label>
          <IconSearch className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
          <input
            id="vivaStudentSearch"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Find any student by name, URN or email"
            className="w-full rounded-xl border border-surface-border/80 bg-white py-2.5 pl-10 pr-3 text-sm shadow-sm outline-none transition-shadow placeholder:text-ink-muted/70 focus:border-accent focus:ring-4 focus:ring-accent/10"
          />
          <AnimatePresence>
            {query.trim() && students && (
              <m.ul
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.16 }}
                className="absolute inset-x-0 top-full z-20 mt-2 overflow-hidden rounded-xl border border-surface-border/70 bg-white/95 py-1 shadow-[0_16px_40px_-12px_rgba(23,43,77,0.3)] backdrop-blur"
              >
                {matches.length === 0 && <li className="px-3 py-2.5 text-sm text-ink-muted">No students match.</li>}
                {matches.map((student) => (
                  <li key={student.id}>
                    <button
                      type="button"
                      onClick={() => {
                        onSelectStudent(student.id);
                        setQuery("");
                      }}
                      className="flex w-full items-center gap-2.5 px-3 py-2 text-left transition-colors hover:bg-surface-subtle"
                    >
                      <VivaAvatar name={student.name} size="sm" />
                      <span className="min-w-0">
                        <span className="block truncate text-sm text-ink">{student.name}</span>
                        <span className="block text-[11px] text-ink-muted">
                          {student.urn || "No URN"} · {student.campus || "No campus"}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </m.ul>
            )}
          </AnimatePresence>
        </div>

        <section className="overflow-hidden rounded-2xl border border-surface-border/70 bg-white shadow-card">
          <header className="flex items-center justify-between gap-2 px-4 pb-2 pt-4">
            <div>
              <h3 className="text-[15px] font-semibold tracking-tight text-ink">Today</h3>
              <p className="text-xs text-ink-muted">
                {agenda ? `${formatVivaDate(`${agenda.date}T12:00:00+05:30`)} · ${bookedCount} booked` : "Loading…"}
              </p>
            </div>
            <button
              type="button"
              onClick={loadAgenda}
              aria-label="Refresh today's vivas"
              className="rounded-full p-2 text-ink-muted transition-colors hover:bg-surface-light hover:text-ink"
            >
              <IconRefresh className="h-4 w-4" />
            </button>
          </header>

          {isAdmin && (
            <div className="px-4 pb-2">
              <label className="sr-only" htmlFor="agendaInstructor">
                Instructor
              </label>
              <select
                id="agendaInstructor"
                value={instructorId}
                onChange={(event) => setInstructorId(event.target.value)}
                className="w-full rounded-lg border border-surface-border bg-surface-subtle/60 px-2.5 py-1.5 text-xs text-ink outline-none focus:border-accent"
              >
                {instructors.map((instructor) => (
                  <option key={instructor.id} value={instructor.id}>
                    {instructor.name}
                    {instructor.id === currentUserId ? " (you)" : ""}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="pb-3">
            {error && <p className="mx-4 rounded-lg bg-danger/5 px-3 py-2 text-sm text-danger">Unable to load today's vivas. Please try again.</p>}
            {!error && !agenda && (
              <div className="flex flex-col gap-2 px-4" aria-hidden="true">
                {[0, 1, 2].map((key) => (
                  <div key={key} className="h-11 animate-pulse rounded-xl bg-surface-light/60" />
                ))}
              </div>
            )}
            {agenda && agenda.seats.length === 0 && (
              <div className="flex flex-col items-center px-6 py-8 text-center">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-surface-light text-primary">
                  <IconSun className="h-5 w-5" />
                </span>
                <p className="mt-2 text-sm font-medium text-ink">No vivas today</p>
                <p className="text-xs text-ink-muted">Release slots from the Slots tab.</p>
              </div>
            )}
            {agenda && agenda.seats.length > 0 && (
              <m.ul variants={listStagger} initial="initial" animate="animate">
                {agenda.seats.map((seat, index) => (
                  <AgendaRow
                    index={index}
                    key={`${seat.slotId}-${seat.seatIndex}`}
                    seat={seat}
                    selected={seat.booking?.student?.id === selectedStudentId}
                    onSelect={onSelectStudent}
                  />
                ))}
              </m.ul>
            )}
            {agenda?.marksError && <p className="px-4 pt-2 text-[11px] text-warning">Marks couldn't be read from the sheet.</p>}
          </div>
        </section>
      </aside>

      <div className="min-w-0">
        <SwapPresence swapKey={selectedStudentId || "none"}>
          {selectedStudentId ? (
            <VivaStudentReport studentId={selectedStudentId} onChanged={loadAgenda} />
          ) : (
            <div className="flex min-h-[320px] flex-col items-center justify-center rounded-2xl border border-dashed border-surface-border bg-white/60 p-8 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-surface-light text-primary">
                <IconSearch className="h-5 w-5" />
              </span>
              <p className="mt-3 text-sm font-medium text-ink">Select a student to begin</p>
              <p className="mt-1 max-w-xs text-xs text-ink-muted">
                Pick someone from today's schedule or search above to open their projects, timeline and viva mark.
              </p>
            </div>
          )}
        </SwapPresence>
      </div>
    </div>
  );
}

export default VivaTodayTab;
