const mongoose = require("mongoose");
const settingsService = require("../services/settingsService");
const Campus = require("../models/Campus");
const User = require("../models/User");
const AppError = require("../utils/AppError");
const { SYNC_FREQUENCIES, ROLES } = require("../constants");

function toPublicSettings(settings) {
  return {
    syncFrequency: settings.syncFrequency,
    lastSweep: settings.lastSweep || null,
    deadlines: settingsService.toPublicDeadlines(settings.deadlines),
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
    const { syncFrequency, deadlines } = req.body;
    let settings = null;

    if (syncFrequency !== undefined) {
      settings = await settingsService.updateSyncFrequency(syncFrequency);
    }
    if (deadlines && typeof deadlines === "object") {
      settings = await settingsService.updateDeadlines(deadlines);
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

async function syncNow(req, res, next) {
  try {
    const settings = await settingsService.triggerManualSync();
    res.json({ settings: toPublicSettings(settings) });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getSettings,
  updateSettings,
  syncNow,
  getDeadlines,
  getCampusDeadlines,
  updateCampusDeadlines,
};
