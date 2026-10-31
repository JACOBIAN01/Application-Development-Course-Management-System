import request from "./client";

function json(method, body) {
  return { method, body: JSON.stringify(body) };
}

function query(params) {
  const search = new URLSearchParams(Object.entries(params).filter(([, value]) => value));
  const text = search.toString();
  return text ? `?${text}` : "";
}

// Student: own mark
export function getMyVivaMarks() {
  return request("/viva/me");
}

// Student: booking
export function getMyVivaStatus() {
  return request("/viva/booking/me");
}

export function dismissVivaNotice() {
  return request("/viva/booking/me/dismiss-notice", { method: "POST" });
}

export function listAvailableVivaSlots() {
  return request("/viva/slots/available");
}

export function bookVivaSeat(slotId, seatIndex) {
  return request(`/viva/slots/${slotId}/book`, json("POST", { seatIndex }));
}

// Staff: setup
export function saveMyMeetLink(link) {
  return request("/viva/meet-link", json("PUT", { link }));
}

export function listVivaCampuses() {
  return request("/viva/campuses");
}

export function listVivaInstructors() {
  return request("/viva/instructors");
}

// Staff: slots
export function listVivaSlots(filters = {}) {
  return request(`/viva/slots${query(filters)}`);
}

export function previewVivaRelease(input) {
  return request("/viva/slots?preview=true", json("POST", input));
}

export function releaseVivaSlots(input) {
  return request("/viva/slots", json("POST", input));
}

export function deleteVivaSlot(slotId) {
  return request(`/viva/slots/${slotId}`, { method: "DELETE" });
}

export function getVivaAgenda(instructorId) {
  return request(`/viva/agenda/today${query({ instructorId })}`);
}

export function exportVivaSchedule(filters = {}) {
  return request(`/viva/schedule/export${query(filters)}`);
}

// Staff: bookings
export function cancelVivaBooking(bookingId) {
  return request(`/viva/bookings/${bookingId}`, { method: "DELETE" });
}

export function rescheduleVivaBooking(bookingId, slotId, seatIndex) {
  return request(`/viva/bookings/${bookingId}`, json("PUT", { slotId, seatIndex }));
}

export function setVivaAttendance(bookingId, attendance) {
  return request(`/viva/bookings/${bookingId}/attendance`, json("PUT", { attendance }));
}

export function reopenVivaJoin(bookingId) {
  return request(`/viva/bookings/${bookingId}/reopen-join`, { method: "POST" });
}

export function listFreeVivaSeats(campusId) {
  return request(`/viva/campuses/${campusId}/free-seats`);
}

// Staff: eligibility
export function listVivaEligible() {
  return request("/viva/eligibility");
}

export function addVivaEligible(studentIds) {
  return request("/viva/eligibility", json("POST", { studentIds }));
}

export function removeVivaEligible(studentId) {
  return request(`/viva/eligibility/${studentId}`, { method: "DELETE" });
}

// Staff: evaluation
export function getVivaReport(studentId) {
  return request(`/viva/students/${studentId}/report`);
}

export function saveVivaMark(studentId, { value, expectedOldValue, force = false }) {
  return request(`/viva/students/${studentId}/mark`, json("PUT", { value, expectedOldValue, force }));
}
