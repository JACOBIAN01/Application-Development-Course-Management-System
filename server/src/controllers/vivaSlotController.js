const vivaSlotService = require("../services/vivaSlotService");
const vivaReportService = require("../services/vivaReportService");

// Thin HTTP layer: every rule lives in the services.
function handle(work) {
  return async function (req, res, next) {
    try {
      res.json(await work(req));
    } catch (error) {
      next(error);
    }
  };
}

module.exports = {
  // Staff
  setMyMeetLink: handle(async (req) => ({ vivaMeetLink: await vivaSlotService.setMyMeetLink(req.user, req.body.link) })),
  listCampuses: handle(async () => ({ campuses: await vivaSlotService.listActiveCampuses() })),
  listInstructors: handle(async () => ({ instructors: await vivaSlotService.listInstructors() })),
  releaseSlots: handle(async (req) =>
    req.query.preview === "true"
      ? { preview: await vivaSlotService.previewRelease(req.user, req.body) }
      : { result: await vivaSlotService.releaseSlots(req.user, req.body) }
  ),
  deleteSlot: handle(async (req) => {
    await vivaSlotService.deleteSlot(req.user, req.params.slotId);
    return { ok: true };
  }),
  listSlots: handle(async (req) => ({ slots: await vivaSlotService.listSlots(req.query) })),
  getTodayAgenda: handle(async (req) => ({ agenda: await vivaSlotService.getTodayAgenda(req.user, req.query) })),
  exportSchedule: handle(async (req) => ({ rows: await vivaSlotService.exportSchedule(req.query) })),
  cancelBooking: handle(async (req) => {
    await vivaSlotService.cancelBooking(req.user, req.params.bookingId);
    return { ok: true };
  }),
  rescheduleBooking: handle(async (req) => {
    await vivaSlotService.rescheduleBooking(req.user, req.params.bookingId, req.body);
    return { ok: true };
  }),
  setAttendance: handle(async (req) => ({
    attendance: await vivaSlotService.setAttendance(req.user, req.params.bookingId, req.body.attendance ?? null),
  })),
  reopenJoin: handle(async (req) => ({ joinOverrideUntil: await vivaSlotService.reopenJoin(req.user, req.params.bookingId) })),
  listFreeSeats: handle(async (req) => ({ slots: await vivaSlotService.listFreeSeatsForReschedule(req.params.campusId) })),
  listEligible: handle(async () => ({ students: await vivaSlotService.listEligible() })),
  addEligible: handle(async (req) => ({ result: await vivaSlotService.addEligible(req.user, req.body.studentIds) })),
  removeEligible: handle(async (req) => ({ result: await vivaSlotService.removeEligible(req.user, req.params.studentId) })),
  getStudentReport: handle(async (req) => ({ report: await vivaReportService.getStudentVivaReport(req.params.studentId) })),
  saveStudentMark: handle(async (req) => vivaReportService.saveStudentVivaMark(req.user, req.params.studentId, req.body)),

  // Student
  getMyStatus: handle(async (req) => ({ status: await vivaSlotService.getMyVivaStatus(req.user) })),
  dismissNotice: handle(async (req) => {
    await vivaSlotService.dismissNotice(req.user);
    return { ok: true };
  }),
  listAvailableSlots: handle(async (req) => ({ slots: await vivaSlotService.listAvailableSlots(req.user) })),
  bookSeat: handle(async (req) => ({
    status: await vivaSlotService.bookSeat(req.user, req.params.slotId, req.body.seatIndex),
  })),
};
