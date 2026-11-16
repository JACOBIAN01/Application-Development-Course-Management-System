const mongoose = require("mongoose");
const { MongoMemoryReplSet } = require("mongodb-memory-server");
const Campus = require("../../src/models/Campus");
const User = require("../../src/models/User");
const VivaSlot = require("../../src/models/VivaSlot");
const VivaBooking = require("../../src/models/VivaBooking");
const VivaEligibility = require("../../src/models/VivaEligibility");
const { ROLES } = require("../../src/constants");

jest.mock("../../src/services/vivaService", () => ({
  isVivaSheetConfigured: jest.fn().mockReturnValue(true),
  ensureRosterRow: jest.fn().mockResolvedValue(undefined),
  getVivaMarksForUrns: jest.fn().mockResolvedValue(new Map()),
}));

const service = require("../../src/services/vivaSlotService");

// 12 Nov 2026 08:00 IST - two days before the slots used below.
const NOW = new Date("2026-11-12T02:30:00Z");
const DATE = "2026-11-14";
const at = (iso) => new Date(iso);
const MEET = "https://meet.google.com/abc-defg-hij";

describe("vivaSlotService", () => {
  let mongoServer;
  let adypu;
  let ru;
  let admin;
  let teacherA;
  let teacherB;
  let alice;
  let bob;
  let ruStudent;

  beforeAll(async () => {
    mongoServer = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    await mongoose.connect(mongoServer.getUri());
    await Promise.all([VivaSlot, VivaBooking, VivaEligibility, User].map((model) => model.init()));
  });

  afterAll(async () => {
    await mongoose.disconnect();
    await mongoServer.stop();
  });

  beforeEach(async () => {
    await Promise.all([Campus, User, VivaSlot, VivaBooking, VivaEligibility].map((model) => model.deleteMany({})));
    adypu = await Campus.create({ name: "ADYPU", emailDomain: "adypu.edu.in" });
    ru = await Campus.create({ name: "RU", emailDomain: "ru.edu.in" });
    admin = await User.create({ name: "Admin", email: "admin@x.co", role: ROLES.ADMIN, vivaMeetLink: MEET });
    teacherA = await User.create({ name: "Teacher A", email: "a@newtonschool.co", role: ROLES.TEACHER, vivaMeetLink: MEET });
    teacherB = await User.create({ name: "Teacher B", email: "b@newtonschool.co", role: ROLES.TEACHER });
    alice = await User.create({ name: "Alice", email: "alice@adypu.edu.in", role: ROLES.STUDENT, urn: "E1", campus: adypu._id });
    bob = await User.create({ name: "Bob", email: "bob@adypu.edu.in", role: ROLES.STUDENT, urn: "E2", campus: adypu._id });
    ruStudent = await User.create({ name: "Ravi", email: "ravi@ru.edu.in", role: ROLES.STUDENT, urn: "R1", campus: ru._id });
  });

  async function release(actor = teacherA, overrides = {}) {
    await service.releaseSlots(actor, { date: DATE, hours: [10, 11], campusId: adypu._id, ...overrides }, NOW);
    return VivaSlot.find().sort({ startAt: 1 });
  }

  async function makeEligible(...students) {
    await service.addEligible(admin, students.map((s) => s._id));
  }

  describe("releaseSlots", () => {
    it("creates IST slots for the chosen campus and is safe to repeat", async () => {
      const result = await service.releaseSlots(teacherA, { date: DATE, hours: [10, 11], campusId: adypu._id }, NOW);
      expect(result.created).toBe(2);
      const slots = await VivaSlot.find().sort({ startAt: 1 });
      expect(slots[0].startAt.toISOString()).toBe("2026-11-14T04:30:00.000Z");
      expect(String(slots[0].campus)).toBe(String(adypu._id));

      const again = await service.releaseSlots(teacherA, { date: DATE, hours: [10, 11, 12], campusId: adypu._id }, NOW);
      expect(again.created).toBe(1);
      expect(again.skipped).toBe(2);
    });

    it("lets an admin release for an instructor but not an instructor for someone else", async () => {
      const result = await service.releaseSlots(admin, { date: DATE, hours: [10], campusId: adypu._id, instructorId: teacherA._id }, NOW);
      expect(result.created).toBe(1);
      const slot = await VivaSlot.findOne();
      expect(String(slot.instructor)).toBe(String(teacherA._id));
      expect(String(slot.createdBy)).toBe(String(admin._id));

      await expect(
        service.releaseSlots(teacherA, { date: DATE, hours: [11], campusId: adypu._id, instructorId: admin._id }, NOW)
      ).rejects.toMatchObject({ statusCode: 403 });
    });

    it("accepts the 8-9 PM slot as the last hour", async () => {
      const result = await service.releaseSlots(teacherA, { date: DATE, hours: [20], campusId: adypu._id }, NOW);
      expect(result.created).toBe(1);
    });

    it("rejects bad input", async () => {
      const base = { date: DATE, hours: [10], campusId: adypu._id };
      await expect(service.releaseSlots(teacherA, { ...base, hours: [9] }, NOW)).rejects.toMatchObject({ statusCode: 400 });
      await expect(service.releaseSlots(teacherA, { ...base, hours: [21] }, NOW)).rejects.toMatchObject({ statusCode: 400 });
      await expect(service.releaseSlots(teacherA, { ...base, date: "2026-11-11" }, NOW)).rejects.toMatchObject({ statusCode: 400 });
      await expect(service.releaseSlots(teacherA, { ...base, date: "2027-03-01" }, NOW)).rejects.toMatchObject({ statusCode: 400 });
      await expect(service.releaseSlots(teacherB, base, NOW)).rejects.toMatchObject({ statusCode: 400 }); // no Meet link
      await Campus.updateOne({ _id: adypu._id }, { isActive: false });
      await expect(service.releaseSlots(teacherA, base, NOW)).rejects.toMatchObject({ statusCode: 400 });
    });

    it("uses the IST date, not the UTC date, for 'today'", async () => {
      // 20:00 UTC on 13 Nov = 01:30 IST on 14 Nov - releasing for 14 Nov is "today".
      const lateNight = at("2026-11-13T20:00:00Z");
      const result = await service.releaseSlots(teacherA, { date: DATE, hours: [10], campusId: adypu._id }, lateNight);
      expect(result.created).toBe(1);
      // ...and 13 Nov is already in the past.
      await expect(
        service.releaseSlots(teacherA, { date: "2026-11-13", hours: [17], campusId: adypu._id }, lateNight)
      ).rejects.toMatchObject({ statusCode: 400 });
    });

    it("rejects an hour that has already started", async () => {
      const midMorning = at("2026-11-14T05:00:00Z"); // 10:30 IST
      await expect(
        service.releaseSlots(teacherA, { date: DATE, hours: [10], campusId: adypu._id }, midMorning)
      ).rejects.toMatchObject({ statusCode: 400 });
    });
  });

  describe("bookSeat", () => {
    it("books an exact seat and blocks a second booking, even with another instructor", async () => {
      const [slot10] = await release();
      await service.releaseSlots(admin, { date: DATE, hours: [14], campusId: adypu._id }, NOW);
      const adminSlot = await VivaSlot.findOne({ instructor: admin._id });
      await makeEligible(alice);

      await service.bookSeat(alice, slot10._id, 1, NOW);
      const booking = await VivaBooking.findOne({ student: alice._id });
      expect(booking.startAt.toISOString()).toBe("2026-11-14T04:45:00.000Z");

      await expect(service.bookSeat(alice, adminSlot._id, 0, NOW)).rejects.toMatchObject({ statusCode: 409 });
    });

    it("rejects ineligible, other-campus, cut-off and invalid seats", async () => {
      const [slot10] = await release();
      await expect(service.bookSeat(alice, slot10._id, 0, NOW)).rejects.toMatchObject({ statusCode: 403 });

      await makeEligible(alice, ruStudent);
      await expect(service.bookSeat(ruStudent, slot10._id, 0, NOW)).rejects.toMatchObject({ statusCode: 403 });
      await expect(service.bookSeat(alice, slot10._id, 4, NOW)).rejects.toMatchObject({ statusCode: 400 });
      await expect(service.bookSeat(alice, slot10._id, "1.5", NOW)).rejects.toMatchObject({ statusCode: 400 });

      const fiftyMinutesBefore = at("2026-11-14T03:40:00Z"); // 09:10 IST, seat 0 at 10:00
      await expect(service.bookSeat(alice, slot10._id, 0, fiftyMinutesBefore)).rejects.toMatchObject({ statusCode: 400 });
    });

    it("gives a seat to exactly one of two students booking it at once", async () => {
      const [slot10] = await release();
      await makeEligible(alice, bob);
      const results = await Promise.allSettled([
        service.bookSeat(alice, slot10._id, 2, NOW),
        service.bookSeat(bob, slot10._id, 2, NOW),
      ]);
      expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
      expect(results.find((r) => r.status === "rejected").reason.statusCode).toBe(409);
      expect(await VivaBooking.countDocuments({ status: "active" })).toBe(1);
    });

    it("never leaves a booking on a deleted slot", async () => {
      const [slot10] = await release();
      await makeEligible(alice);
      await Promise.allSettled([service.bookSeat(alice, slot10._id, 0, NOW), service.deleteSlot(teacherA, slot10._id)]);
      const slotExists = await VivaSlot.exists({ _id: slot10._id });
      const bookings = await VivaBooking.countDocuments({ slot: slot10._id, status: "active" });
      expect(Boolean(slotExists) || bookings === 0).toBe(true);
      expect(!slotExists && bookings > 0).toBe(false);
    });
  });

  describe("available slots", () => {
    it("shows only the student's campus, with no names or Meet links", async () => {
      const [slot10] = await release();
      await service.releaseSlots(teacherA, { date: DATE, hours: [15], campusId: ru._id }, NOW);
      await makeEligible(alice, bob);
      await service.bookSeat(bob, slot10._id, 0, NOW);

      const slots = await service.listAvailableSlots(alice, NOW);
      expect(slots).toHaveLength(2); // ADYPU 10 and 11, not RU 15
      expect(slots[0].seats.map((s) => s.state)).toEqual(["booked", "free", "free", "free"]);
      const json = JSON.stringify(slots);
      expect(json).not.toContain("Bob");
      expect(json).not.toContain("meet.google.com");
    });

    it("is empty for a student who isn't eligible", async () => {
      await release();
      expect(await service.listAvailableSlots(alice, NOW)).toEqual([]);
    });
  });

  describe("join window", () => {
    async function bookedAliceAtTen() {
      const [slot10] = await release();
      await makeEligible(alice);
      await service.bookSeat(alice, slot10._id, 0, NOW); // 10:00-10:15 IST = 04:30-04:45Z
    }

    it("sends the Meet link only from 2 minutes before to 2 minutes after the seat", async () => {
      await bookedAliceAtTen();
      const link = async (iso) => (await service.getMyVivaStatus(alice, at(iso))).booking.meetLink;
      expect(await link("2026-11-14T04:27:00Z")).toBeNull();
      expect(await link("2026-11-14T04:28:00Z")).toBe(MEET);
      expect(await link("2026-11-14T04:46:00Z")).toBe(MEET);
      expect(await link("2026-11-14T04:47:00Z")).toBeNull();
    });

    it("lets staff reopen join for 10 minutes", async () => {
      await bookedAliceAtTen();
      const booking = await VivaBooking.findOne({ student: alice._id });
      await service.reopenJoin(teacherA, booking._id, at("2026-11-14T04:50:00Z"));
      const status = await service.getMyVivaStatus(alice, at("2026-11-14T04:59:00Z"));
      expect(status.booking.meetLink).toBe(MEET);
      const later = await service.getMyVivaStatus(alice, at("2026-11-14T05:01:00Z"));
      expect(later.booking.meetLink).toBeNull();
    });
  });

  describe("cancel and reschedule", () => {
    it("allows admin to cancel any booking, instructors only their own; student sees a notice and can rebook", async () => {
      const [slot10] = await release();
      await makeEligible(alice);
      await service.bookSeat(alice, slot10._id, 0, NOW);
      const booking = await VivaBooking.findOne({ student: alice._id });

      const otherTeacher = await User.create({ name: "C", email: "c@newtonschool.co", role: ROLES.TEACHER });
      await expect(service.cancelBooking(otherTeacher, booking._id, NOW)).rejects.toMatchObject({ statusCode: 403 });

      await service.cancelBooking(admin, booking._id, NOW);
      let status = await service.getMyVivaStatus(alice, NOW);
      expect(status.booking).toBeNull();
      expect(status.notice.type).toBe("cancelled");

      await service.dismissNotice(alice, NOW);
      status = await service.getMyVivaStatus(alice, NOW);
      expect(status.notice).toBeNull();

      await service.bookSeat(alice, slot10._id, 0, NOW);
      expect(await VivaBooking.countDocuments({ student: alice._id, status: "active" })).toBe(1);
    });

    it("lets admin move a booking to another instructor's free seat in the student's campus", async () => {
      const [slot10] = await release();
      await service.releaseSlots(admin, { date: DATE, hours: [14], campusId: adypu._id }, NOW);
      await service.releaseSlots(admin, { date: DATE, hours: [15], campusId: ru._id }, NOW);
      const adminSlot = await VivaSlot.findOne({ instructor: admin._id, campus: adypu._id });
      const ruSlot = await VivaSlot.findOne({ campus: ru._id });
      await makeEligible(alice, bob);
      await service.bookSeat(alice, slot10._id, 0, NOW);
      await service.bookSeat(bob, adminSlot._id, 1, NOW);
      const booking = await VivaBooking.findOne({ student: alice._id });

      await expect(service.rescheduleBooking(teacherA, booking._id, { slotId: adminSlot._id, seatIndex: 2 }, NOW)).rejects.toMatchObject({ statusCode: 403 });
      await expect(service.rescheduleBooking(admin, booking._id, { slotId: adminSlot._id, seatIndex: 1 }, NOW)).rejects.toMatchObject({ statusCode: 409 });
      await expect(service.rescheduleBooking(admin, booking._id, { slotId: ruSlot._id, seatIndex: 0 }, NOW)).rejects.toMatchObject({ statusCode: 400 });

      await service.rescheduleBooking(admin, booking._id, { slotId: adminSlot._id, seatIndex: 2 }, NOW);
      const status = await service.getMyVivaStatus(alice, NOW);
      expect(status.booking.startAt.toISOString()).toBe("2026-11-14T09:00:00.000Z"); // 14:30 IST
      expect(status.notice.type).toBe("rescheduled");
      // Old seat is free again.
      const free = await service.listAvailableSlots(bob, NOW);
      expect(free.find((s) => String(s.id) === String(slot10._id)).seats[0].state).toBe("free");
    });
  });

  describe("eligibility", () => {
    it("skips students without a URN and cancels the booking when removed", async () => {
      const noUrn = await User.create({ name: "N", email: "n@adypu.edu.in", role: ROLES.STUDENT, campus: adypu._id });
      const result = await service.addEligible(admin, [alice._id, noUrn._id]);
      expect(result.added).toBe(1);
      expect(result.skipped[0].reason).toBe("No URN");

      const [slot10] = await release();
      await service.bookSeat(alice, slot10._id, 0, NOW);
      const removed = await service.removeEligible(admin, alice._id, NOW);
      expect(removed.cancelledBookings).toBe(1);
      expect(await VivaBooking.countDocuments({ student: alice._id, status: "active" })).toBe(0);
    });
  });

  describe("attendance and hooks", () => {
    it("records attendance", async () => {
      const [slot10] = await release();
      await makeEligible(alice);
      await service.bookSeat(alice, slot10._id, 0, NOW);
      const booking = await VivaBooking.findOne({ student: alice._id });
      expect(await service.setAttendance(teacherA, booking._id, "absent")).toBe("absent");
      await expect(service.setAttendance(teacherA, booking._id, "late")).rejects.toMatchObject({ statusCode: 400 });
    });

    it("frees the seat when a student is removed and cancels on campus change", async () => {
      const [slot10] = await release();
      await makeEligible(alice, bob);
      await service.bookSeat(alice, slot10._id, 0, NOW);
      await service.bookSeat(bob, slot10._id, 1, NOW);

      await service.removeAllForStudent(alice._id);
      expect(await VivaBooking.countDocuments({ student: alice._id })).toBe(0);

      await service.cancelForCampusChange(bob._id, NOW);
      const status = await service.getMyVivaStatus(bob, NOW);
      expect(status.booking).toBeNull();
      expect(status.notice).toMatchObject({ type: "cancelled", reason: "campus-changed" });
    });

    it("blocks removing an instructor with booked students and clears their empty slots", async () => {
      const [slot10] = await release();
      await makeEligible(alice);
      await service.bookSeat(alice, slot10._id, 0, NOW);
      await expect(service.prepareInstructorRemoval(teacherA._id, NOW)).rejects.toMatchObject({ statusCode: 409 });

      await service.cancelBooking(admin, (await VivaBooking.findOne())._id, NOW);
      await service.prepareInstructorRemoval(teacherA._id, NOW);
      expect(await VivaSlot.countDocuments({ instructor: teacherA._id })).toBe(0);
    });
  });

  describe("deleteSlot", () => {
    it("only deletes an empty slot, and only by its owner or an admin", async () => {
      const [slot10, slot11] = await release();
      await makeEligible(alice);
      await service.bookSeat(alice, slot10._id, 0, NOW);
      await expect(service.deleteSlot(teacherA, slot10._id)).rejects.toMatchObject({ statusCode: 409 });
      await expect(service.deleteSlot(teacherB, slot11._id)).rejects.toMatchObject({ statusCode: 403 });
      await service.deleteSlot(admin, slot11._id);
      expect(await VivaSlot.exists({ _id: slot11._id })).toBeNull();
    });
  });

  describe("setMyMeetLink", () => {
    it("validates the link and refuses to clear it with upcoming slots", async () => {
      await expect(service.setMyMeetLink(teacherB, "https://zoom.us/j/1", NOW)).rejects.toMatchObject({ statusCode: 400 });
      expect(await service.setMyMeetLink(teacherB, "https://meet.google.com/xyz-abcd-efg/", NOW)).toBe(
        "https://meet.google.com/xyz-abcd-efg"
      );
      expect(await service.setMyMeetLink(teacherB, "https://meet.google.com/meet/vjs-affp-vpt?authuser=0", NOW)).toBe(
        "https://meet.google.com/vjs-affp-vpt"
      );
      await release();
      await expect(service.setMyMeetLink(teacherA, "", NOW)).rejects.toMatchObject({ statusCode: 409 });
    });
  });
});
