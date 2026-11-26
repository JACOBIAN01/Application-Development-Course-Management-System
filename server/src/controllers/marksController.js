const studentMarksService = require("../services/studentMarksService");
const majorProjectMarksService = require("../services/majorProjectMarksService");

async function getMyMarks(req, res, next) {
  try {
    const { marks } = await studentMarksService.getStudentMarks(req.user);
    res.json({ marks });
  } catch (error) {
    next(error);
  }
}

// Kept separate from getMyMarks so a failure reading the Major Project
// sheets never hides the student's other marks.
async function getMyMajorProjectMarks(req, res, next) {
  try {
    const majorProject = await majorProjectMarksService.getMajorProjectMarks(req.user.urn);
    res.json({ majorProject });
  } catch (error) {
    next(error);
  }
}

module.exports = { getMyMarks, getMyMajorProjectMarks };
