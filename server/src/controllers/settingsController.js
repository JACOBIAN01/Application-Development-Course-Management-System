const mongoose = require("mongoose");
const settingsService = require("../services/settingsService");
const teamRosterService = require("../services/teamRosterService");
const capstoneSheetService = require("../services/capstoneSheetService");
const Campus = require("../models/Campus");
const User = require("../models/User");
const AppError = require("../utils/AppError");
const { SYNC_FREQUENCIES, ROLES, MARK_SUBJECTS } = require("../constants");

function toPublicSettings(settings) {
  return {
    syncFrequency: settings.syncFrequency,
    lastSweep: settings.lastSweep || null,
    lastTeamSync: settings.lastTeamSync || null,
  };
}

async function getSettings(req, res, next) {
  try {
    const settings = await settingsService.getSettings();
    res.json({ settings: toPublicSettings(settings), availableFrequencies: Object.values(SYNC_FREQUENCIES) });
  } catch (error) {
    next(error);
  }
}

async function updateSettings(req, res, next) {
  try {
    const { syncFrequency } = req.body;
    let settings = null;

    if (syncFrequency !== undefined) {
      settings = await settingsService.updateSyncFrequency(syncFrequency);
    }
    if (!settings) {
      settings = await settingsService.getSettings();
    }

    res.json({ settings: toPublicSettings(settings) });
  } catch (error) {
    next(error);
  }
}

// Resolves which campus's deadlines to return. With no ?studentId, uses
// the caller's own campus (works for a student viewing their own
// dashboard). With ?studentId, the caller must be that same student, or a
// teacher/admin viewing on behalf of a student - used by
// ProjectDetailPage/StudentProjectsPage, which show another student's
// projects and must resolve that student's campus, not the viewer's own.
async function resolveTargetCampusId(req) {
  const { studentId } = req.query;
  if (!studentId) {
    return req.user.campus || null;
  }

  if (!mongoose.Types.ObjectId.isValid(studentId)) {
    throw new AppError("Student not found.", 404);
  }

  if (req.user.role === ROLES.STUDENT) {
    if (studentId !== req.user._id.toString()) {
      throw new AppError("You do not have access to this student's data.", 403);
    }
    return req.user.campus || null;
  }

  const student = await User.findOne({ _id: studentId, role: ROLES.STUDENT }).select("campus");
  if (!student) {
    throw new AppError("Student not found.", 404);
  }
  return student.campus || null;
}

// Open to all authenticated roles (unlike the broader GET / above, which
// is admin+teacher only and also returns lastSweep/syncFrequency) -
// students need to see their own deadlines but nothing else here.
async function getDeadlines(req, res, next) {
  try {
    const campusId = await resolveTargetCampusId(req);
    const deadlines = await settingsService.resolveDeadlinesForCampus(campusId);
    res.json({ deadlines });
  } catch (error) {
    next(error);
  }
}

async function getCampusDeadlines(req, res, next) {
  try {
    const campusDeadlines = await settingsService.getCampusDeadlinesTable();
    res.json({ campusDeadlines });
  } catch (error) {
    next(error);
  }
}

async function updateCampusDeadlines(req, res, next) {
  try {
    const { campusId } = req.params;
    const { deadlines } = req.body;

    if (!mongoose.Types.ObjectId.isValid(campusId)) {
      throw new AppError("Campus not found.", 404);
    }
    const campus = await Campus.findById(campusId);
    if (!campus) {
      throw new AppError("Campus not found.", 404);
    }
    if (!deadlines || typeof deadlines !== "object") {
      throw new AppError("Deadlines are required.", 400);
    }

    const updated = await settingsService.updateCampusDeadlines(campusId, deadlines);
    res.json({
      campusId: campus._id,
      campusName: campus.name,
      isActive: campus.isActive,
      deadlines: updated,
    });
  } catch (error) {
    next(error);
  }
}

// Open to all authenticated roles, same rationale/campus-resolution as
// getDeadlines above - a student needs to know whether their own Major
// Project is Individual or Group before the frontend decides which UI to
// show.
async function getMajorProjectConfig(req, res, next) {
  try {
    const campusId = await resolveTargetCampusId(req);
    const config = await settingsService.resolveMajorProjectConfigForCampus(campusId);
    res.json({ config });
  } catch (error) {
    next(error);
  }
}

async function getMajorProjectConfigTable(req, res, next) {
  try {
    const rows = await settingsService.getMajorProjectConfigTable();
    res.json({ majorProjectConfig: rows });
  } catch (error) {
    next(error);
  }
}

async function updateMajorProjectConfig(req, res, next) {
  try {
    const { campusId } = req.params;
    const { mode, teamSize, minTeamSize, maxTeamSize } = req.body;

    if (!mongoose.Types.ObjectId.isValid(campusId)) {
      throw new AppError("Campus not found.", 404);
    }
    const campus = await Campus.findById(campusId);
    if (!campus) {
      throw new AppError("Campus not found.", 404);
    }

    const config = {};
    if (mode !== undefined) config.mode = mode;
    if (teamSize !== undefined) config.teamSize = teamSize;
    if (minTeamSize !== undefined) config.minTeamSize = minTeamSize;
    if (maxTeamSize !== undefined) config.maxTeamSize = maxTeamSize;

    const updated = await settingsService.updateMajorProjectConfig(campusId, config);
    res.json({
      campusId: campus._id,
      campusName: campus.name,
      isActive: campus.isActive,
      ...updated,
    });
  } catch (error) {
    next(error);
  }
}

async function syncNow(req, res, next) {
  try {
    const settings = await settingsService.triggerManualSync();
    res.json({ settings: toPublicSettings(settings) });
  } catch (error) {
    next(error);
  }
}

async function syncTeams(req, res, next) {
  try {
    const summary = await settingsService.triggerTeamSync();
    res.json({ summary });
  } catch (error) {
    next(error);
  }
}

async function getMajorProjectPendingGroups(req, res, next) {
  try {
    const pendingGroups = await teamRosterService.getPendingGroups();
    res.json({ pendingGroups });
  } catch (error) {
    next(error);
  }
}

// Open to all authenticated roles - students need to see the rubric to
// understand their own marks breakdown.
async function getMajorProjectRubric(req, res, next) {
  try {
    const rubric = await settingsService.getMajorProjectRubric();
    res.json({ rubric });
  } catch (error) {
    next(error);
  }
}

async function addMajorProjectRubricComponent(req, res, next) {
  try {
    const { label, maxMarks } = req.body;
    const component = await teamRosterService.addRubricComponent({ label, maxMarks: maxMarks ?? null });
    res.status(201).json({ component });
  } catch (error) {
    next(error);
  }
}

async function removeMajorProjectRubricComponent(req, res, next) {
  try {
    const { key } = req.params;
    await teamRosterService.removeRubricComponent(key);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
}

// Open to all authenticated roles - students need to see the ASD/ISD/DE
// rubrics to understand their own marks breakdown, same as the flat
// Major Project rubric above.
async function getCapstoneRubrics(req, res, next) {
  try {
    const rubrics = await settingsService.getCapstoneRubrics();
    res.json({ rubrics });
  } catch (error) {
    next(error);
  }
}

async function addCapstoneRubricComponent(req, res, next) {
  try {
    const { subject, deStack, label, maxMarks } = req.body;
    if (!Object.values(MARK_SUBJECTS).includes(subject)) {
      throw new AppError("Invalid subject.", 400);
    }
    const component = await settingsService.addCapstoneRubricComponent({
      subject,
      deStack,
      label,
      maxMarks: maxMarks ?? null,
    });
    res.status(201).json({ component });
  } catch (error) {
    next(error);
  }
}

async function removeCapstoneRubricComponent(req, res, next) {
  try {
    const { subject, key } = req.params;
    const { deStack } = req.query;
    if (!Object.values(MARK_SUBJECTS).includes(subject)) {
      throw new AppError("Invalid subject.", 400);
    }
    await settingsService.removeCapstoneRubricComponent({ subject, deStack, key });
    res.status(204).send();
  } catch (error) {
    next(error);
  }
}

// Manual, admin-only pull of whatever a teacher typed directly into the
// ASD/ISD/DE sheet tabs - parallel to syncTeams above, same response
// shape ({rowsProcessed, errors}) rendered the same way.
async function syncCapstoneMarks(req, res, next) {
  try {
    const rubrics = await settingsService.getCapstoneRubrics();
    const summary = await capstoneSheetService.syncCapstoneMarksFromSheet(rubrics);
    res.json({ summary });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getSettings,
  updateSettings,
  syncNow,
  syncTeams,
  getMajorProjectPendingGroups,
  getDeadlines,
  getCampusDeadlines,
  updateCampusDeadlines,
  getMajorProjectConfig,
  getMajorProjectConfigTable,
  updateMajorProjectConfig,
  getMajorProjectRubric,
  addMajorProjectRubricComponent,
  removeMajorProjectRubricComponent,
  getCapstoneRubrics,
  addCapstoneRubricComponent,
  removeCapstoneRubricComponent,
  syncCapstoneMarks,
};
