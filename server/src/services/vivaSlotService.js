const mongoose = require("mongoose");
const VivaSlot = require("../models/VivaSlot");
const VivaBooking = require("../models/VivaBooking");
const VivaEligibility = require("../models/VivaEligibility");
const User = require("../models/User");
const Campus = require("../models/Campus");
const AppError = require("../utils/AppError");
const { VIVA, VIVA_BOOKING_STATUSES, VIVA_ATTENDANCE, ROLES } = require("../constants");
const { istDateString, isValidDateString, istDateHourToDate, addMinutes } = require("../utils/istTime");
const vivaService = require("./vivaService");

const ACTIVE = VIVA_BOOKING_STATUSES.ACTIVE;
const CANCELLED = VIVA_BOOKING_STATUSES.CANCELLED;
const SLOT_MINUTES = VIVA.SEAT_MINUTES * VIVA.SEATS_PER_SLOT;
const MEET_LINK_REGEX = /^https:\/\/meet\.google\.com\/[a-z]{3}-[a-z]{4}-[a-z]{3}$/;
const MAX_ELIGIBILITY_BATCH = 500;

// ---------- small helpers ----------

function assertObjectId(id, label) {
  if (!mongoose.isValidObjectId(id)) {
    throw new AppError(`${label} not found.`, 404);
  }
}

function sameId(a, b) {
  return String(a?._id ?? a) === String(b?._id ?? b);
}

function isAdmin(user) {
  return user.role === ROLES.ADMIN;
}

function parseSeatIndex(value) {
  const seatIndex = Number(value);
  if (!Number.isInteger(seatIndex) || seatIndex < 0 || seatIndex >= VIVA.SEATS_PER_SLOT) {
    throw new AppError("Invalid seat.", 400);
  }
  return seatIndex;
}

function seatStartAt(slotStartAt, seatIndex) {
  return addMinutes(slotStartAt, seatIndex * VIVA.SEAT_MINUTES);
}

// The student may join from JOIN_EARLY_MINUTES before their seat until
// JOIN_LATE_MINUTES after it, or later if staff reopened it.
function joinWindow(booking) {
  const opensAt = addMinutes(booking.startAt, -VIVA.JOIN_EARLY_MINUTES);
  const normalClose = addMinutes(booking.startAt, VIVA.SEAT_MINUTES + VIVA.JOIN_LATE_MINUTES);
  const override = booking.joinOverrideUntil;
  const closesAt = override && override > normalClose ? override : normalClose;
  return { opensAt, closesAt };
}

function isDuplicateKey(error, indexName) {
  return error?.code === 11000 && (!indexName || String(error.message).includes(indexName));
}

// Every multi-document write here goes through a transaction, same pattern
// as teamSwapService. Rules are re-checked inside the transaction.
async function inTransaction(work) {
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await work(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
}

// Writing the slot/eligibility doc inside a booking transaction makes it
// conflict with a concurrent delete of that doc (see VivaSlot.revision).
async function touch(Model, id, session) {
  await Model.updateOne({ _id: id }, { $inc: { revision: 1 } }, { session });
}

async function loadActiveCampus(campusId) {
  assertObjectId(campusId, "Campus");
  const campus = await Campus.findById(campusId);
  if (!campus) {
    throw new AppError("Campus not found.", 404);
  }
  if (!campus.isActive) {
    throw new AppError("This campus is inactive.", 400);
  }
  return campus;
}

function istTodayRange(now) {
  const today = istDateString(now);
  const start = new Date(`${today}T00:00:00${VIVA.IST_OFFSET}`);
  return { start, end: addMinutes(start, 24 * 60) };
}

function parseDateRange({ from, to }, now) {
  const today = istTodayRange(now).start;
  let start = today;
  let end = addMinutes(today, 15 * 24 * 60);
  if (from) {
    if (!isValidDateString(from)) throw new AppError("Invalid 'from' date.", 400);
    start = new Date(`${from}T00:00:00${VIVA.IST_OFFSET}`);
  }
  if (to) {
    if (!isValidDateString(to)) throw new AppError("Invalid 'to' date.", 400);
    end = addMinutes(new Date(`${to}T00:00:00${VIVA.IST_OFFSET}`), 24 * 60);
  }
  if (end <= start) {
    throw new AppError("'to' must be on or after 'from'.", 400);
  }
  return { start, end };
}

// ---------- staff: Meet link, campuses, instructors ----------

async function setMyMeetLink(staff, link, now = new Date()) {
  // Pasted links often carry zero-width characters, a query string (?authuser=0) or capitals.
  const normalized = String(link ?? "")
    .replace(/[\u200B-\u200D\u2060\uFEFF]/g, "")
    .trim()
    .split(/[?#]/)[0]
    .replace(/\/+$/, "")
    .toLowerCase()
    // meet.google.com/meet/abc-defg-hij is the same room as meet.google.com/abc-defg-hij.
    .replace(/^(https:\/\/meet\.google\.com)\/meet\//, "$1/");

  if (!normalized) {
    const upcoming = await VivaSlot.exists({ instructor: staff._id, startAt: { $gte: addMinutes(now, -SLOT_MINUTES) } });
    if (upcoming) {
      throw new AppError("You can't remove your Meet link while you have upcoming viva slots.", 409);
    }
    staff.vivaMeetLink = null;
  } else {
    if (!MEET_LINK_REGEX.test(normalized)) {
      throw new AppError("Enter a Google Meet link like https://meet.google.com/abc-defg-hij.", 400);
    }
    staff.vivaMeetLink = normalized;
  }

  await staff.save();
  return staff.vivaMeetLink;
}

async function listActiveCampuses() {
  const campuses = await Campus.find({ isActive: true }).sort({ name: 1 });
  return campuses.map((campus) => ({
    id: campus._id,
    name: campus.name,
    vivaSheetConfigured: vivaService.isVivaSheetConfigured(campus.name),
  }));
}

async function listInstructors() {
  const users = await User.find({ role: { $in: [ROLES.TEACHER, ROLES.ADMIN] } })
    .sort({ name: 1 })
    .select("name email role vivaMeetLink");
  return users.map((user) => ({
    id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
    hasMeetLink: Boolean(user.vivaMeetLink),
  }));
}

// ---------- staff: releasing and deleting slots ----------

async function resolveInstructor(actor, instructorId) {
  if (!instructorId || sameId(instructorId, actor._id)) {
    return actor;
  }
  if (!isAdmin(actor)) {
    throw new AppError("Only an administrator can release slots for another instructor.", 403);
  }
  assertObjectId(instructorId, "Instructor");
  const instructor = await User.findOne({ _id: instructorId, role: { $in: [ROLES.TEACHER, ROLES.ADMIN] } });
  if (!instructor) {
    throw new AppError("Instructor not found.", 404);
  }
  return instructor;
}

function parseHours(hours) {
  if (!Array.isArray(hours) || hours.length === 0) {
    throw new AppError("Select at least one hour.", 400);
  }
  const parsed = hours.map(Number);
  const valid = parsed.every((hour) => Number.isInteger(hour) && hour >= VIVA.FIRST_HOUR && hour <= VIVA.LAST_HOUR);
  if (!valid) {
    throw new AppError(`Hours must be between ${VIVA.FIRST_HOUR}:00 and ${VIVA.LAST_HOUR}:00.`, 400);
  }
  return [...new Set(parsed)].sort((a, b) => a - b);
}

// Shared by preview and release, so both apply exactly the same rules.
async function planRelease(actor, { date, hours, campusId, instructorId }, now) {
  if (!isValidDateString(date)) {
    throw new AppError("A valid date is required.", 400);
  }
  const today = istDateString(now);
  const lastAllowed = istDateString(addMinutes(now, VIVA.MAX_DAYS_AHEAD * 24 * 60));
  if (date < today) {
    throw new AppError("That date is in the past.", 400);
  }
  if (date > lastAllowed) {
    throw new AppError(`Slots can be released at most ${VIVA.MAX_DAYS_AHEAD} days ahead.`, 400);
  }

  const parsedHours = parseHours(hours);
  const campus = await loadActiveCampus(campusId);
  const instructor = await resolveInstructor(actor, instructorId);
  if (!instructor.vivaMeetLink) {
    throw new AppError(
      sameId(instructor._id, actor._id)
        ? "Save your Google Meet link before releasing slots."
        : `${instructor.name} has no Google Meet link saved yet.`,
      400
    );
  }

  const startAts = parsedHours.map((hour) => istDateHourToDate(date, hour));
  if (startAts.some((startAt) => startAt <= now)) {
    throw new AppError("One or more selected hours have already started.", 400);
  }

  const existing = await VivaSlot.find({ instructor: instructor._id, startAt: { $in: startAts } }).select("startAt");
  const existingTimes = new Set(existing.map((slot) => slot.startAt.getTime()));
  const toCreate = startAts.filter((startAt) => !existingTimes.has(startAt.getTime()));

  return {
    instructor,
    campus,
    toCreate,
    summary: {
      date,
      campusName: campus.name,
      instructorName: instructor.name,
      slotsToCreate: toCreate.length,
      seatsToCreate: toCreate.length * VIVA.SEATS_PER_SLOT,
      alreadyExisting: existing.length,
      vivaSheetConfigured: vivaService.isVivaSheetConfigured(campus.name),
    },
  };
}

async function previewRelease(actor, input, now = new Date()) {
  const { summary } = await planRelease(actor, input, now);
  return summary;
}

async function releaseSlots(actor, input, now = new Date()) {
  const { instructor, campus, toCreate, summary } = await planRelease(actor, input, now);

  let created = 0;
  for (const startAt of toCreate) {
    try {
      await VivaSlot.create({ instructor: instructor._id, campus: campus._id, startAt, createdBy: actor._id });
      created += 1;
    } catch (error) {
      // Released by someone else in the meantime - safe to skip.
      if (!isDuplicateKey(error)) throw error;
    }
  }

  console.log(
    `Viva slots released by ${actor._id} for instructor ${instructor._id}, campus ${campus.name}, ${summary.date}: ${created} created.`
  );
  return { ...summary, created, skipped: summary.alreadyExisting + (toCreate.length - created) };
}

async function deleteSlot(actor, slotId) {
  assertObjectId(slotId, "Slot");
  await inTransaction(async (session) => {
    const slot = await VivaSlot.findById(slotId).session(session);
    if (!slot) {
      throw new AppError("Slot not found.", 404);
    }
    if (!isAdmin(actor) && !sameId(slot.instructor, actor._id)) {
      throw new AppError("You can only delete your own slots.", 403);
    }
    const booked = await VivaBooking.exists({ slot: slot._id, status: ACTIVE }).session(session);
    if (booked) {
      throw new AppError("This slot has bookings. Cancel or reschedule them first.", 409);
    }
    await VivaSlot.deleteOne({ _id: slot._id }, { session });
  });
  console.log(`Viva slot ${slotId} deleted by ${actor._id}.`);
}

// ---------- staff: listing ----------

function toStudentRef(student) {
  if (!student) return null;
  return { id: student._id, name: student.name, urn: student.urn || null, email: student.email };
}

function toStaffBooking(booking) {
  return {
    id: booking._id,
    student: toStudentRef(booking.student),
    attendance: booking.attendance,
    joinOverrideUntil: booking.joinOverrideUntil,
  };
}

// One slots query + one bookings query, never one query per slot.
async function buildStaffSlots(slotFilter) {
  const slots = await VivaSlot.find(slotFilter)
    .sort({ startAt: 1 })
    .populate("instructor", "name")
    .populate("campus", "name");
  const bookings = await VivaBooking.find({ slot: { $in: slots.map((slot) => slot._id) }, status: ACTIVE }).populate(
    "student",
    "name urn email"
  );

  const bySlotSeat = new Map(bookings.map((booking) => [`${booking.slot}:${booking.seatIndex}`, booking]));

  return slots.map((slot) => {
    const seats = Array.from({ length: VIVA.SEATS_PER_SLOT }, (_, seatIndex) => {
      const booking = bySlotSeat.get(`${slot._id}:${seatIndex}`);
      return {
        seatIndex,
        startAt: seatStartAt(slot.startAt, seatIndex),
        booking: booking ? toStaffBooking(booking) : null,
      };
    });
    return {
      id: slot._id,
      startAt: slot.startAt,
      endAt: addMinutes(slot.startAt, SLOT_MINUTES),
      campus: slot.campus ? { id: slot.campus._id, name: slot.campus.name } : null,
      instructor: slot.instructor ? { id: slot.instructor._id, name: slot.instructor.name } : null,
      bookedCount: seats.filter((seat) => seat.booking).length,
      seats,
    };
  });
}

async function listSlots({ from, to, campusId, instructorId } = {}, now = new Date()) {
  const { start, end } = parseDateRange({ from, to }, now);
  const filter = { startAt: { $gte: start, $lt: end } };
  if (campusId) {
    assertObjectId(campusId, "Campus");
    filter.campus = campusId;
  }
  if (instructorId) {
    assertObjectId(instructorId, "Instructor");
    filter.instructor = instructorId;
  }
  return buildStaffSlots(filter);
}

// The instructor's viva day: their seats today, with Now/Next flags and
// each booked student's current mark (one sheet read per campus).
async function getTodayAgenda(actor, { instructorId } = {}, now = new Date()) {
  let instructor = actor._id;
  if (instructorId && !sameId(instructorId, actor._id)) {
    if (!isAdmin(actor)) {
      throw new AppError("You can only view your own agenda.", 403);
    }
    assertObjectId(instructorId, "Instructor");
    instructor = instructorId;
  }

  const { start, end } = istTodayRange(now);
  const slots = await buildStaffSlots({ instructor, startAt: { $gte: start, $lt: end } });

  const seats = slots.flatMap((slot) =>
    slot.seats.map((seat) => ({ ...seat, slotId: slot.id, campus: slot.campus }))
  );

  const marksByUrn = new Map();
  const urnsByCampus = new Map();
  for (const seat of seats) {
    const urn = seat.booking?.student?.urn;
    if (urn && seat.campus) {
      if (!urnsByCampus.has(seat.campus.name)) urnsByCampus.set(seat.campus.name, []);
      urnsByCampus.get(seat.campus.name).push(urn);
    }
  }
  let marksError = false;
  for (const [campusName, urns] of urnsByCampus) {
    try {
      const marks = await vivaService.getVivaMarksForUrns(urns, campusName);
      for (const [urn, mark] of marks) marksByUrn.set(urn, mark);
    } catch {
      marksError = true;
    }
  }

  let nextFlagged = false;
  const agenda = seats.map((seat) => {
    const endAt = addMinutes(seat.startAt, VIVA.SEAT_MINUTES);
    const isNow = seat.startAt <= now && now < endAt;
    let isNext = false;
    if (!isNow && !nextFlagged && seat.booking && seat.startAt > now) {
      isNext = true;
      nextFlagged = true;
    }
    const urn = seat.booking?.student?.urn;
    return {
      ...seat,
      endAt,
      isNow,
      isNext,
      mark: urn && marksByUrn.has(urn) ? marksByUrn.get(urn) : null,
    };
  });

  return { date: istDateString(now), seats: agenda, marksError };
}

async function exportSchedule(filters, now = new Date()) {
  const slots = await listSlots(filters, now);
  return slots.flatMap((slot) =>
    slot.seats.map((seat) => ({
      startAt: seat.startAt,
      campus: slot.campus?.name || "",
      instructor: slot.instructor?.name || "",
      studentName: seat.booking?.student?.name || "",
      urn: seat.booking?.student?.urn || "",
      email: seat.booking?.student?.email || "",
      attendance: seat.booking?.attendance || "",
    }))
  );
}

// ---------- staff: managing bookings ----------

async function cancelBooking(actor, bookingId, now = new Date()) {
  assertObjectId(bookingId, "Booking");
  await inTransaction(async (session) => {
    const booking = await VivaBooking.findOne({ _id: bookingId, status: ACTIVE }).session(session);
    if (!booking) {
      throw new AppError("Booking not found.", 404);
    }
    if (!isAdmin(actor)) {
      const slot = await VivaSlot.findById(booking.slot).session(session);
      if (!slot || !sameId(slot.instructor, actor._id)) {
        throw new AppError("You can only cancel bookings in your own slots.", 403);
      }
    }
    Object.assign(booking, {
      status: CANCELLED,
      changedBy: actor._id,
      changedAt: now,
      cancelReason: null,
      noticeDismissedAt: null,
    });
    await booking.save({ session });
  });
  console.log(`Viva booking ${bookingId} cancelled by ${actor._id}.`);
}

async function rescheduleBooking(actor, bookingId, { slotId, seatIndex }, now = new Date()) {
  if (!isAdmin(actor)) {
    throw new AppError("Only an administrator can reschedule a booking.", 403);
  }
  assertObjectId(bookingId, "Booking");
  assertObjectId(slotId, "Slot");
  const targetSeat = parseSeatIndex(seatIndex);

  try {
    await inTransaction(async (session) => {
      const booking = await VivaBooking.findOne({ _id: bookingId, status: ACTIVE }).session(session);
      if (!booking) {
        throw new AppError("Booking not found.", 404);
      }
      if (sameId(booking.slot, slotId) && booking.seatIndex === targetSeat) {
        return;
      }

      // Sequential on purpose: operations inside one transaction session
      // must not run in parallel.
      const student = await User.findById(booking.student).session(session);
      const slot = await VivaSlot.findById(slotId).session(session);
      if (!slot) {
        throw new AppError("Slot not found.", 404);
      }
      if (!student || !sameId(slot.campus, student.campus)) {
        throw new AppError("That slot is for a different campus than the student's.", 400);
      }
      const startAt = seatStartAt(slot.startAt, targetSeat);
      if (startAt <= now) {
        throw new AppError("That time has already passed.", 400);
      }
      const taken = await VivaBooking.exists({ slot: slot._id, seatIndex: targetSeat, status: ACTIVE }).session(session);
      if (taken) {
        throw new AppError("That time was just taken. Please pick another.", 409);
      }

      Object.assign(booking, {
        rescheduledFrom: booking.startAt,
        slot: slot._id,
        seatIndex: targetSeat,
        startAt,
        attendance: null,
        joinOverrideUntil: null,
        changedBy: actor._id,
        changedAt: now,
        noticeDismissedAt: null,
      });
      await booking.save({ session });
      await touch(VivaSlot, slot._id, session);
    });
  } catch (error) {
    if (isDuplicateKey(error)) {
      throw new AppError("That time was just taken. Please pick another.", 409);
    }
    throw error;
  }
  console.log(`Viva booking ${bookingId} rescheduled by ${actor._id} to slot ${slotId} seat ${targetSeat}.`);
}

async function setAttendance(actor, bookingId, value) {
  assertObjectId(bookingId, "Booking");
  if (value !== null && !Object.values(VIVA_ATTENDANCE).includes(value)) {
    throw new AppError("Attendance must be present, absent, or cleared.", 400);
  }
  const booking = await VivaBooking.findOneAndUpdate(
    { _id: bookingId, status: ACTIVE },
    { $set: { attendance: value } },
    { new: true }
  );
  if (!booking) {
    throw new AppError("Booking not found.", 404);
  }
  console.log(`Viva booking ${bookingId} attendance set to ${value} by ${actor._id}.`);
  return booking.attendance;
}

async function reopenJoin(actor, bookingId, now = new Date()) {
  assertObjectId(bookingId, "Booking");
  const until = addMinutes(now, VIVA.REOPEN_JOIN_MINUTES);
  const booking = await VivaBooking.findOneAndUpdate(
    { _id: bookingId, status: ACTIVE },
    { $set: { joinOverrideUntil: until } },
    { new: true }
  );
  if (!booking) {
    throw new AppError("Booking not found.", 404);
  }
  console.log(`Viva booking ${bookingId} join reopened until ${until.toISOString()} by ${actor._id}.`);
  return until;
}

// ---------- free seats (student booking + admin reschedule) ----------

// Seats per slot for a campus, with no student names or Meet links - the
// same data is shown to students. `forStudent` applies the booking cutoff.
async function listSeatsForCampus(campusId, { forStudent, now }) {
  const campus = await Campus.findById(campusId);
  if (!campus || !campus.isActive) {
    return [];
  }

  const slots = await VivaSlot.find({
    campus: campusId,
    startAt: { $gt: addMinutes(now, -SLOT_MINUTES), $lt: addMinutes(now, VIVA.MAX_DAYS_AHEAD * 24 * 60) },
  })
    .sort({ startAt: 1 })
    .populate("instructor", "name");
  const bookings = await VivaBooking.find({ slot: { $in: slots.map((slot) => slot._id) }, status: ACTIVE }).select(
    "slot seatIndex"
  );
  const taken = new Set(bookings.map((booking) => `${booking.slot}:${booking.seatIndex}`));
  const earliestBookable = forStudent ? addMinutes(now, VIVA.BOOKING_CUTOFF_MINUTES) : now;

  return slots
    .map((slot) => {
      const seats = Array.from({ length: VIVA.SEATS_PER_SLOT }, (_, seatIndex) => {
        const startAt = seatStartAt(slot.startAt, seatIndex);
        let state = "free";
        if (taken.has(`${slot._id}:${seatIndex}`)) state = "booked";
        else if (startAt <= earliestBookable) state = "closed";
        return { seatIndex, startAt, state };
      });
      return {
        id: slot._id,
        startAt: slot.startAt,
        endAt: addMinutes(slot.startAt, SLOT_MINUTES),
        instructorName: slot.instructor?.name || "Instructor",
        freeCount: seats.filter((seat) => seat.state === "free").length,
        seats,
      };
    })
    .filter((slot) => slot.seats.some((seat) => seat.startAt > now));
}

async function listFreeSeatsForReschedule(campusId, now = new Date()) {
  assertObjectId(campusId, "Campus");
  return listSeatsForCampus(campusId, { forStudent: false, now });
}

// ---------- eligibility ----------

async function listEligible() {
  const entries = await VivaEligibility.find()
    .sort({ createdAt: -1 })
    .populate({ path: "student", select: "name urn email campus", populate: { path: "campus", select: "name" } });
  const live = entries.filter((entry) => entry.student);
  const bookings = await VivaBooking.find({ student: { $in: live.map((entry) => entry.student._id) }, status: ACTIVE })
    .populate({ path: "slot", select: "instructor campus", populate: { path: "instructor", select: "name" } });
  const bookingByStudent = new Map(bookings.map((booking) => [String(booking.student), booking]));

  return live.map((entry) => {
    const booking = bookingByStudent.get(String(entry.student._id));
    return {
      student: { ...toStudentRef(entry.student), campus: entry.student.campus?.name || null, campusId: entry.student.campus?._id || null },
      addedAt: entry.createdAt,
      booking: booking
        ? {
            id: booking._id,
            startAt: booking.startAt,
            instructorName: booking.slot?.instructor?.name || null,
            attendance: booking.attendance,
          }
        : null,
    };
  });
}

// `awaitRosterRows` is for one-off scripts, which must not exit before the
// sheet rows are written; the HTTP request doesn't wait for them.
async function addEligible(actor, studentIds, { awaitRosterRows = false } = {}) {
  if (!Array.isArray(studentIds) || studentIds.length === 0) {
    throw new AppError("Select at least one student.", 400);
  }
  if (studentIds.length > MAX_ELIGIBILITY_BATCH) {
    throw new AppError(`Add at most ${MAX_ELIGIBILITY_BATCH} students at a time.`, 400);
  }
  const ids = [...new Set(studentIds.map(String))];
  if (!ids.every((id) => mongoose.isValidObjectId(id))) {
    throw new AppError("Invalid student id.", 400);
  }

  const students = await User.find({ _id: { $in: ids }, role: ROLES.STUDENT }).populate("campus", "name");
  const skipped = [];
  const added = [];

  for (const student of students) {
    if (!student.urn) {
      skipped.push({ id: student._id, name: student.name, reason: "No URN" });
      continue;
    }
    if (!student.campus) {
      skipped.push({ id: student._id, name: student.name, reason: "No campus" });
      continue;
    }
    const result = await VivaEligibility.updateOne(
      { student: student._id },
      { $setOnInsert: { student: student._id, addedBy: actor._id } },
      { upsert: true }
    );
    if (result.upsertedCount) {
      added.push(student);
    }
  }
  const missing = ids.length - students.length;

  // Pre-create each student's Viva Marks row so saving a mark on viva day
  // never has to append one. Best-effort and not awaited: ensureRosterRow
  // never throws, and a large batch shouldn't hold the request open.
  const rosterRows = Promise.all(
    added.map((student) =>
      vivaService.ensureRosterRow({ urn: student.urn, name: student.name, campusName: student.campus.name })
    )
  ).catch(() => {});
  if (awaitRosterRows) {
    await rosterRows;
  }

  console.log(`Viva eligibility: ${added.length} student(s) added by ${actor._id}.`);
  return { added: added.length, alreadyEligible: students.length - added.length - skipped.length, skipped, missing };
}

async function removeEligible(actor, studentId, now = new Date()) {
  assertObjectId(studentId, "Student");
  const cancelled = await inTransaction(async (session) => {
    const removed = await VivaEligibility.findOneAndDelete({ student: studentId }, { session });
    if (!removed) {
      throw new AppError("This student is not on the eligible list.", 404);
    }
    const result = await VivaBooking.updateMany(
      { student: studentId, status: ACTIVE },
      { $set: { status: CANCELLED, changedBy: actor._id, changedAt: now, cancelReason: "not-eligible" } },
      { session }
    );
    return result.modifiedCount;
  });
  console.log(`Viva eligibility removed for ${studentId} by ${actor._id} (${cancelled} booking(s) cancelled).`);
  return { cancelledBookings: cancelled };
}

// ---------- student ----------

async function isEligible(studentId) {
  return Boolean(await VivaEligibility.exists({ student: studentId }));
}

function buildNotice(booking) {
  if (booking.status === CANCELLED) {
    return { type: "cancelled", reason: booking.cancelReason, from: booking.startAt, to: null, at: booking.changedAt };
  }
  if (booking.rescheduledFrom) {
    return { type: "rescheduled", from: booking.rescheduledFrom, to: booking.startAt, at: booking.changedAt };
  }
  return null;
}

async function getMyVivaStatus(student, now = new Date()) {
  const eligible = await isEligible(student._id);

  const active = await VivaBooking.findOne({ student: student._id, status: ACTIVE }).populate({
    path: "slot",
    select: "instructor",
    populate: { path: "instructor", select: "name vivaMeetLink" },
  });

  let booking = null;
  if (active) {
    const { opensAt, closesAt } = joinWindow(active);
    const canJoin = opensAt <= now && now < closesAt;
    booking = {
      startAt: active.startAt,
      endAt: addMinutes(active.startAt, VIVA.SEAT_MINUTES),
      joinOpensAt: opensAt,
      joinClosesAt: closesAt,
      instructorName: active.slot?.instructor?.name || null,
      // Only inside the join window - the frontend gray-out is not the
      // control; the link simply isn't sent before or after.
      meetLink: canJoin ? active.slot?.instructor?.vivaMeetLink || null : null,
    };
  }

  // Latest staff change the student hasn't dismissed. A cancellation is
  // stale once the student has booked again after it.
  let notice = null;
  const changed = await VivaBooking.findOne({
    student: student._id,
    changedAt: { $ne: null },
    noticeDismissedAt: null,
  }).sort({ changedAt: -1 });
  if (changed) {
    const superseded = changed.status === CANCELLED && active && active.createdAt > changed.changedAt;
    if (!superseded) {
      notice = buildNotice(changed);
    }
  }

  return { eligible, serverNow: now, booking, notice };
}

async function dismissNotice(student, now = new Date()) {
  await VivaBooking.updateMany(
    { student: student._id, changedAt: { $ne: null }, noticeDismissedAt: null },
    { $set: { noticeDismissedAt: now } }
  );
}

async function listAvailableSlots(student, now = new Date()) {
  if (!student.campus || !(await isEligible(student._id))) {
    return [];
  }
  return listSeatsForCampus(student.campus, { forStudent: true, now });
}

async function bookSeat(student, slotId, seatIndexInput, now = new Date()) {
  assertObjectId(slotId, "Slot");
  const seatIndex = parseSeatIndex(seatIndexInput);

  try {
    await inTransaction(async (session) => {
      const eligibility = await VivaEligibility.findOne({ student: student._id }).session(session);
      if (!eligibility) {
        throw new AppError("You are not eligible to book a viva slot.", 403);
      }
      const slot = await VivaSlot.findById(slotId).populate("campus", "isActive").session(session);
      if (!slot) {
        throw new AppError("This slot is no longer available.", 404);
      }
      if (!student.campus || !sameId(slot.campus, student.campus) || !slot.campus.isActive) {
        throw new AppError("This slot is not available for your campus.", 403);
      }
      const startAt = seatStartAt(slot.startAt, seatIndex);
      if (startAt <= addMinutes(now, VIVA.BOOKING_CUTOFF_MINUTES)) {
        throw new AppError(`Booking closes ${VIVA.BOOKING_CUTOFF_MINUTES} minutes before the viva starts.`, 400);
      }
      if (await VivaBooking.exists({ student: student._id, status: ACTIVE }).session(session)) {
        throw new AppError("You have already booked a viva slot.", 409);
      }
      if (await VivaBooking.exists({ slot: slot._id, seatIndex, status: ACTIVE }).session(session)) {
        throw new AppError("This time was just taken. Please pick another.", 409);
      }

      await VivaBooking.create([{ slot: slot._id, student: student._id, seatIndex, startAt }], { session });
      await touch(VivaSlot, slot._id, session);
      await touch(VivaEligibility, eligibility._id, session);
    });
  } catch (error) {
    if (isDuplicateKey(error, "one_active_booking_per_student")) {
      throw new AppError("You have already booked a viva slot.", 409);
    }
    if (isDuplicateKey(error)) {
      throw new AppError("This time was just taken. Please pick another.", 409);
    }
    throw error;
  }

  console.log(`Viva seat booked: student ${student._id}, slot ${slotId}, seat ${seatIndex}.`);
  return getMyVivaStatus(student, now);
}

// ---------- hooks used by other services ----------

// Student account deleted: free their seat and drop their eligibility.
async function removeAllForStudent(studentId) {
  await VivaBooking.deleteMany({ student: studentId });
  await VivaEligibility.deleteMany({ student: studentId });
}

// Campus changed (email edit): their booked slot belongs to the old
// campus, so cancel it; they'll see a notice and can book in the new one.
async function cancelForCampusChange(studentId, now = new Date()) {
  const result = await VivaBooking.updateMany(
    { student: studentId, status: ACTIVE },
    { $set: { status: CANCELLED, changedBy: studentId, changedAt: now, cancelReason: "campus-changed", noticeDismissedAt: null } }
  );
  if (result.modifiedCount) {
    console.log(`Viva booking for ${studentId} cancelled after campus change.`);
  }
}

// Instructor removal: refuse while students are booked with them; drop
// their empty future slots so nothing dangles.
async function prepareInstructorRemoval(instructorId, now = new Date()) {
  const futureSlots = await VivaSlot.find({ instructor: instructorId, startAt: { $gt: addMinutes(now, -SLOT_MINUTES) } }).select("_id");
  const slotIds = futureSlots.map((slot) => slot._id);
  const booked = await VivaBooking.exists({ slot: { $in: slotIds }, status: ACTIVE });
  if (booked) {
    throw new AppError(
      "This instructor has students booked in upcoming viva slots. Reschedule or cancel those bookings first.",
      409
    );
  }
  await VivaSlot.deleteMany({ _id: { $in: slotIds } });
}

module.exports = {
  joinWindow,
  setMyMeetLink,
  listActiveCampuses,
  listInstructors,
  previewRelease,
  releaseSlots,
  deleteSlot,
  listSlots,
  getTodayAgenda,
  exportSchedule,
  cancelBooking,
  rescheduleBooking,
  setAttendance,
  reopenJoin,
  listFreeSeatsForReschedule,
  listEligible,
  addEligible,
  removeEligible,
  isEligible,
  getMyVivaStatus,
  dismissNotice,
  listAvailableSlots,
  bookSeat,
  removeAllForStudent,
  cancelForCampusChange,
  prepareInstructorRemoval,
};
