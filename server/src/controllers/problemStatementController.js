const problemStatementService = require("../services/problemStatementService");
const projectService = require("../services/projectService");
const { PROJECT_TYPES } = require("../constants");

async function listProblemStatements(req, res, next) {
  try {
    const { type } = req.query;

    const [all, chosenSheetIds] = await Promise.all([
      problemStatementService.readAll(),
      projectService.getChosenSheetIdsForCampus(req.user.campus),
    ]);
    const takenInMyCampus = new Set(chosenSheetIds);

    // Shared ("Shared" status) problem statements are unlimited, but
    // restricted to Minor Project slots - excluded here when the caller is
    // filling their Major Project. The selection endpoint enforces this
    // too, so this is purely a list-view convenience, not the boundary.
    const available = all.filter((ps) => {
      const isShared = ps.status === problemStatementService.SHARED;
      if (isShared && type === PROJECT_TYPES.MAJOR_PROJECT) {
        return false;
      }
      return isShared || !takenInMyCampus.has(ps.sheetId);
    });

    res.json({
      problemStatements: available.map((ps) => ({
        sheetId: ps.sheetId,
        title: ps.title,
        description: ps.description,
        shared: ps.status === problemStatementService.SHARED,
      })),
    });
  } catch (error) {
    next(error);
  }
}

module.exports = { listProblemStatements };
