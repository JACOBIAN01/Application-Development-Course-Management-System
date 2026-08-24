const problemStatementService = require("../services/problemStatementService");
const projectService = require("../services/projectService");

async function listProblemStatements(req, res, next) {
  try {
    const [all, chosenSheetIds] = await Promise.all([
      problemStatementService.readAll(),
      projectService.getChosenSheetIdsForCampus(req.user.campus),
    ]);
    const takenInMyCampus = new Set(chosenSheetIds);
    const available = all.filter((ps) => !takenInMyCampus.has(ps.sheetId));

    res.json({
      problemStatements: available.map((ps) => ({
        sheetId: ps.sheetId,
        title: ps.title,
        description: ps.description,
      })),
    });
  } catch (error) {
    next(error);
  }
}

module.exports = { listProblemStatements };
