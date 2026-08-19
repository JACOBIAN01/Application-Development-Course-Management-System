const vivaService = require("../services/vivaService");

async function getMyVivaMarks(req, res, next) {
  try {
    const viva = await vivaService.getVivaMarks(req.user.urn);
    res.json({ viva });
  } catch (error) {
    next(error);
  }
}

module.exports = { getMyVivaMarks };
