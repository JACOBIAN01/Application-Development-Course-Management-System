const problemStatementService = require("../services/problemStatementService");

async function listProblemStatements(req, res, next) {
  try {
    const problemStatements = await problemStatementService.listAvailable();
    res.json({
      problemStatements: problemStatements.map((ps) => ({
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
