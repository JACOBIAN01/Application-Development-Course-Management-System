const marksPortalService = require("./marksPortalService");
const campusService = require("./campusService");
const capstoneMarkService = require("./capstoneMarkService");
const Project = require("../models/Project");
const { PROJECT_TYPES, MARK_SUBJECTS } = require("../constants");

// One student's Marks Portal marks. Shared by the student's own view
// (GET /api/marks/me) and the staff view (GET /api/students/:id/marks) so
// the two can never show different numbers.
async function getStudentMarks(student) {
  const campusName = await campusService.getCampusNameById(student.campus?._id || student.campus);
  const marks = await marksPortalService.getMarksForUrn(student.urn, campusName);

  // A teamed Major Project is graded through the Major Project evaluation
  // sheets, not through the individual Marks Portal sheet - that sheet's
  // Major Project column is never written for a teamed student in the
  // first place, so `marks.majorProject` stays null for them.
  const majorProject = await Project.findOne({ student: student._id, type: PROJECT_TYPES.MAJOR_PROJECT });
  const isCapstoneTeamed = Boolean(majorProject?.team);

  // Additive: this student's own capstone (ASD/ISD/DE) subject scores.
  // `isCapstoneTeamed` tells the frontend which set of rows to show - a
  // student not on a Group-mode team never gets ASD/ISD/DE records at all.
  marks.isCapstoneTeamed = isCapstoneTeamed;
  if (isCapstoneTeamed) {
    const capstoneMarks = await capstoneMarkService.getStudentCapstoneMarks(student._id);
    const bySubject = new Map(capstoneMarks.map((m) => [m.subject, m.final ?? null]));
    marks.asd = bySubject.get(MARK_SUBJECTS.ASD) ?? null;
    marks.isd = bySubject.get(MARK_SUBJECTS.ISD) ?? null;
    marks.de = bySubject.get(MARK_SUBJECTS.DE) ?? null;
  }

  return { marks, campusName };
}

module.exports = { getStudentMarks };
