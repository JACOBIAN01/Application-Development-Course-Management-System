const express = require("express");
const requireAuth = require("../middleware/auth");
const requireRole = require("../middleware/requireRole");
const { ROLES } = require("../constants");
const vivaController = require("../controllers/vivaController");
const slots = require("../controllers/vivaSlotController");

const router = express.Router();

const student = [requireAuth, requireRole(ROLES.STUDENT)];
const staff = [requireAuth, requireRole(ROLES.TEACHER, ROLES.ADMIN)];
const admin = [requireAuth, requireRole(ROLES.ADMIN)];

// Student: own viva mark (from the Viva Marks sheet)
router.get("/me", ...student, vivaController.getMyVivaMarks);

// Student: booking
router.get("/booking/me", ...student, slots.getMyStatus);
router.post("/booking/me/dismiss-notice", ...student, slots.dismissNotice);
router.get("/slots/available", ...student, slots.listAvailableSlots);
router.post("/slots/:slotId/book", ...student, slots.bookSeat);

// Staff: setup
router.put("/meet-link", ...staff, slots.setMyMeetLink);
router.get("/campuses", ...staff, slots.listCampuses);
router.get("/campuses/:campusId/free-seats", ...admin, slots.listFreeSeats);
router.get("/instructors", ...admin, slots.listInstructors);

// Staff: slots and bookings (ownership rules enforced in the service)
router.get("/slots", ...staff, slots.listSlots);
router.post("/slots", ...staff, slots.releaseSlots);
router.delete("/slots/:slotId", ...staff, slots.deleteSlot);
router.get("/agenda/today", ...staff, slots.getTodayAgenda);
router.get("/schedule/export", ...staff, slots.exportSchedule);
router.delete("/bookings/:bookingId", ...staff, slots.cancelBooking);
router.put("/bookings/:bookingId", ...admin, slots.rescheduleBooking);
router.put("/bookings/:bookingId/attendance", ...staff, slots.setAttendance);
router.post("/bookings/:bookingId/reopen-join", ...staff, slots.reopenJoin);

// Staff: eligibility
router.get("/eligibility", ...staff, slots.listEligible);
router.post("/eligibility", ...staff, slots.addEligible);
router.delete("/eligibility/:studentId", ...staff, slots.removeEligible);

// Staff: evaluation
router.get("/students/:studentId/report", ...staff, slots.getStudentReport);
router.put("/students/:studentId/mark", ...staff, slots.saveStudentMark);

module.exports = router;
