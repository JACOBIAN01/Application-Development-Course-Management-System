const mongoose = require("mongoose");
const User = require("../models/User");
const VivaBooking = require("../models/VivaBooking");
const VivaMarkLog = require("../models/VivaMarkLog");
const AppError = require("../utils/AppError");
const parseMarkValue = require("../utils/parseMarkValue");
const parseMarkCell = require("../utils/parseMarkCell");
const { ROLES, VIVA, VIVA_BOOKING_STATUSES } = require("../constants");
const vivaService = require("./vivaService");
const vivaSlotService = require("./vivaSlotService");

async function loadStudent(studentId) {
  if (!mongoose.isValidObjectId(studentId)) {
    throw new AppError("Student not found.", 404);
  }
  const student = await User.findOne({ _id: studentId, role: ROLES.STUDENT }).populate("campus", "name");
  if (!student) {
    throw new AppError("Student not found.", 404);
  }
  return student;
}

// The viva-specific part of a student's report: who they are, their
// booking, and their current mark straight from the sheet. Projects,
// timeline and commits come from the existing student/project endpoints.
// A Sheets failure must not block the rest of the report.
async function getStudentVivaReport(studentId) {
  const student = await loadStudent(studentId);
  const campusName = student.campus?.name || null;

  const [eligible, booking] = await Promise.all([
    vivaSlotService.isEligible(student._id),
    VivaBooking.findOne({ student: student._id, status: VIVA_BOOKING_STATUSES.ACTIVE }).populate({
      path: "slot",
      select: "instructor",
      populate: { path: "instructor", select: "name" },
    }),
  ]);

  let mark = null;
  let markError = null;
  try {
    mark = (await vivaService.getVivaMarks(student.urn, campusName)).viva;
  } catch (error) {
    markError = error.message;
  }

  return {
    student: {
      id: student._id,
      name: student.name,
      urn: student.urn || null,
      email: student.email,
      campus: campusName,
    },
    eligible,
    booking: booking
      ? {
          id: booking._id,
          startAt: booking.startAt,
          instructorName: booking.slot?.instructor?.name || null,
          attendance: booking.attendance,
          joinOverrideUntil: booking.joinOverrideUntil,
        }
      : null,
    viva: { mark, maxMarks: VIVA.MAX_MARKS, sheetConfigured: vivaService.isVivaSheetConfigured(campusName), error: markError },
  };
}

function normalizeMarkInput(value) {
  if (value === "" || value === undefined) {
    return null;
  }
  return value;
}

// Staff write of a student's single viva mark to the sheet, with an audit
// log entry (the sheet itself keeps no history of who changed what).
async function saveStudentVivaMark(actor, studentId, { value, expectedOldValue, force }) {
  const student = await loadStudent(studentId);
  const parsed = parseMarkValue(normalizeMarkInput(value), { maxMarks: VIVA.MAX_MARKS, label: "Viva mark" });
  const expected = parseMarkCell(normalizeMarkInput(expectedOldValue));

  const { oldValue, newValue } = await vivaService.setVivaMark({
    urn: student.urn,
    name: student.name,
    campusName: student.campus?.name || null,
    value: parsed,
    expectedOldValue: expected,
    force: force === true,
  });

  await VivaMarkLog.create({
    student: student._id,
    urn: student.urn,
    campus: student.campus?._id || null,
    oldValue,
    newValue,
    changedBy: actor._id,
  });
  console.log(`Viva mark for ${student._id} changed ${oldValue} -> ${newValue} by ${actor._id}.`);

  return { mark: newValue };
}

module.exports = { getStudentVivaReport, saveStudentVivaMark };
