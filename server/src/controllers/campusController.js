const mongoose = require("mongoose");
const campusService = require("../services/campusService");
const AppError = require("../utils/AppError");

function toPublicCampus(campus) {
  return {
    id: campus._id,
    name: campus.name,
    emailDomain: campus.emailDomain,
    isActive: campus.isActive,
  };
}

async function listCampuses(req, res, next) {
  try {
    const campuses = await campusService.listCampuses({ includeInactive: true });
    res.json({ campuses: campuses.map(toPublicCampus) });
  } catch (error) {
    next(error);
  }
}

async function createCampus(req, res, next) {
  try {
    const { name, emailDomain } = req.body;
    const campus = await campusService.createCampus({ name, emailDomain });
    res.status(201).json({ campus: toPublicCampus(campus) });
  } catch (error) {
    next(error);
  }
}

async function updateCampus(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new AppError("Campus not found.", 404);
    }
    const { name, emailDomain } = req.body;
    const campus = await campusService.updateCampus(id, { name, emailDomain });
    res.json({ campus: toPublicCampus(campus) });
  } catch (error) {
    next(error);
  }
}

async function deactivateCampus(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new AppError("Campus not found.", 404);
    }
    const campus = await campusService.setActive(id, false);
    res.json({ campus: toPublicCampus(campus) });
  } catch (error) {
    next(error);
  }
}

async function activateCampus(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new AppError("Campus not found.", 404);
    }
    const campus = await campusService.setActive(id, true);
    res.json({ campus: toPublicCampus(campus) });
  } catch (error) {
    next(error);
  }
}

module.exports = { listCampuses, createCampus, updateCampus, deactivateCampus, activateCampus, toPublicCampus };
