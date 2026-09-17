const { PROJECT_STATUSES } = require("../constants");

// Shared by analyticsService and teamAnalyticsService, which both report
// overall/byCampus stats keyed by the same project status enum.
function createStatusCountsBucket() {
  const statusCounts = {};
  Object.values(PROJECT_STATUSES).forEach((status) => {
    statusCounts[status] = 0;
  });
  return statusCounts;
}

// Lazily creates (or returns the existing) per-campus bucket. Campus-less
// records are excluded from byCampus entirely, so callers get `null` back
// and should fold those records into `overall` only.
function getOrCreateBucket(byCampus, campusName, emptyBucketFn) {
  if (!campusName) {
    return null;
  }
  if (!byCampus[campusName]) {
    byCampus[campusName] = emptyBucketFn();
  }
  return byCampus[campusName];
}

module.exports = { createStatusCountsBucket, getOrCreateBucket };
