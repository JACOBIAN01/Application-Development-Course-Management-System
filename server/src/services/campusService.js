const Campus = require("../models/Campus");
const User = require("../models/User");
const AppError = require("../utils/AppError");
const { ROLES } = require("../constants");
const problemStatementService = require("./problemStatementService");

const DOMAIN_REGEX = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/i;

function normalizeDomain(emailDomain) {
  return (emailDomain || "").trim().toLowerCase().replace(/^@/, "");
}

function emailDomain(email) {
  return (email || "").split("@")[1]?.toLowerCase() || null;
}

function validateFields({ name, emailDomain: domain }) {
  if (!name || !name.trim()) {
    throw new AppError("Campus name is required.", 400);
  }
  const normalizedDomain = normalizeDomain(domain);
  if (!normalizedDomain || !DOMAIN_REGEX.test(normalizedDomain)) {
    throw new AppError("A valid email domain is required (e.g. example.edu.in).", 400);
  }
  return { name: name.trim(), emailDomain: normalizedDomain };
}

async function listCampuses({ includeInactive = true } = {}) {
  const filter = includeInactive ? {} : { isActive: true };
  return Campus.find(filter).sort({ name: 1 });
}

async function createCampus({ name, emailDomain: domain }) {
  const fields = validateFields({ name, emailDomain: domain });

  const existing = await Campus.findOne({ $or: [{ name: fields.name }, { emailDomain: fields.emailDomain }] });
  if (existing) {
    throw new AppError(
      existing.emailDomain === fields.emailDomain
        ? "A campus with this email domain already exists."
        : "A campus with this name already exists.",
      409
    );
  }

  const campus = await Campus.create(fields);
  // Best-effort: the sheet column is also created lazily on first selection.
  try {
    await problemStatementService.ensureCampusColumn(campus.name);
  } catch (error) {
    console.error("Failed to add campus column to the problem statements sheet:", error.message);
  }
  return campus;
}

async function updateCampus(id, { name, emailDomain: domain }) {
  const campus = await Campus.findById(id);
  if (!campus) {
    throw new AppError("Campus not found.", 404);
  }

  const fields = validateFields({ name, emailDomain: domain });
  const domainChanged = fields.emailDomain !== campus.emailDomain;

  const conflict = await Campus.findOne({
    _id: { $ne: campus._id },
    $or: [{ name: fields.name }, { emailDomain: fields.emailDomain }],
  });
  if (conflict) {
    throw new AppError(
      conflict.emailDomain === fields.emailDomain
        ? "A campus with this email domain already exists."
        : "A campus with this name already exists.",
      409
    );
  }

  const previousName = campus.name;
  campus.name = fields.name;
  campus.emailDomain = fields.emailDomain;
  await campus.save();

  if (previousName !== campus.name) {
    await problemStatementService.renameCampusColumn(previousName, campus.name);
  }

  if (domainChanged) {
    await reassignStudentCampuses();
  }

  return campus;
}

async function setActive(id, isActive) {
  const campus = await Campus.findById(id);
  if (!campus) {
    throw new AppError("Campus not found.", 404);
  }

  campus.isActive = isActive;
  await campus.save();
  return campus;
}

async function findActiveCampusByEmail(email) {
  const domain = emailDomain(email);
  if (!domain) {
    return null;
  }
  return Campus.findOne({ emailDomain: domain, isActive: true });
}

// The Sheets integration only ever has a campus id in hand (student.campus,
// req.user.campus) and needs the campus's name to route to the right
// per-campus sheet - this is the one lookup every one of those call sites
// shares.
async function getCampusNameById(campusId) {
  if (!campusId) {
    return null;
  }
  const campus = await Campus.findById(campusId).select("name");
  return campus?.name || null;
}

// Re-matches every student's stored email against the current set of
// active campuses and updates their assignment where it has changed
// (including clearing it if no active campus matches anymore). Run
// whenever a campus's emailDomain changes, since that can shift which
// campus a student's email now resolves to. Deliberately does not touch
// already-selected problem statements (Project.problemStatement.campus is
// an immutable snapshot of which campus's pool a selection was made from).
async function reassignStudentCampuses() {
  const activeCampuses = await Campus.find({ isActive: true });
  const students = await User.find({ role: ROLES.STUDENT });

  for (const student of students) {
    const domain = emailDomain(student.email);
    const match = activeCampuses.find((campus) => campus.emailDomain === domain);
    const nextCampusId = match ? match._id : null;
    const currentCampusId = student.campus ? student.campus.toString() : null;

    if ((nextCampusId ? nextCampusId.toString() : null) !== currentCampusId) {
      student.campus = nextCampusId;
      await student.save();
    }
  }
}

module.exports = {
  listCampuses,
  createCampus,
  updateCampus,
  setActive,
  findActiveCampusByEmail,
  getCampusNameById,
  reassignStudentCampuses,
};
