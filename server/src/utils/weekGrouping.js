const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

// Groups items into 1-indexed week buckets relative to a reference date.
// Deliberately generic - Phase 10 calls this with a single project's first
// commit as the reference (per-project relative weeks); a future
// cross-student analytics view can call it with a shared/global reference
// date instead, without duplicating this math.
function groupByWeek(items, getDate, referenceDate) {
  if (!referenceDate || items.length === 0) {
    return [];
  }

  const referenceMs = referenceDate.getTime();
  const buckets = new Map();

  for (const item of items) {
    const weekIndex = Math.max(Math.floor((getDate(item).getTime() - referenceMs) / WEEK_MS), 0);
    const weekNumber = weekIndex + 1;

    if (!buckets.has(weekNumber)) {
      const startDate = new Date(referenceMs + weekIndex * WEEK_MS);
      const endDate = new Date(startDate.getTime() + WEEK_MS - 1);
      buckets.set(weekNumber, { weekNumber, startDate, endDate, items: [] });
    }
    buckets.get(weekNumber).items.push(item);
  }

  return Array.from(buckets.values()).sort((a, b) => a.weekNumber - b.weekNumber);
}

module.exports = { groupByWeek };
