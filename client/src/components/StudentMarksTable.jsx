import { useState } from "react";
import {
  INDIVIDUAL_PROJECT_MARK_ROWS,
  TEAM_PROJECT_MARK_ROWS,
  VIVA_MARK_ROWS,
  formatMark,
  computeGrandTotal,
  grandTotalMax as computeGrandTotalMax,
  withMajorProject,
} from "../utils/marks";

// The Marks Portal table, shared by the student's own Marks Portal and the
// staff "Marks" view of a student. CSS only (no Framer Motion), since
// students load it on the main bundle.

// A student is graded on the group Major Project if the portal links their
// Major Project to a team, or if the Major Project evaluation sheets list
// them - some graded teams were never set up as teams in the portal.
export function isGroupMajorProject(marks, majorProject) {
  return Boolean(
    marks?.isCapstoneTeamed || majorProject?.consistency || majorProject?.project || majorProject?.video
  );
}

export function marksSummary(marks, viva, majorProject) {
  if (!marks) {
    return { projectRows: null, grandTotal: null, grandTotalMax: null };
  }
  const projectRows = isGroupMajorProject(marks, majorProject) ? TEAM_PROJECT_MARK_ROWS : INDIVIDUAL_PROJECT_MARK_ROWS;
  const merged = withMajorProject(marks, majorProject);
  return {
    projectRows: projectRows.map((row) => ({ ...row, value: merged[row.key] })),
    grandTotal: computeGrandTotal(merged, viva, projectRows),
    grandTotalMax: computeGrandTotalMax(projectRows),
  };
}

function hasValue(value) {
  return value !== null && value !== undefined;
}

function Score({ value, max }) {
  return hasValue(value) ? `${value} / ${max}` : "Grading in progress";
}

function Paragraphs({ text }) {
  if (!text) {
    return null;
  }
  return <p className="whitespace-pre-line text-sm leading-relaxed text-ink">{text}</p>;
}

function DetailHeading({ title, value, max }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-surface-border pb-2">
      <h3 className="text-sm font-semibold text-ink">{title}</h3>
      <span className="text-sm font-semibold text-ink">
        <Score value={value} max={max} />
      </span>
    </div>
  );
}

function Pending({ children }) {
  return <p className="mt-3 text-sm text-ink-muted">{children}</p>;
}

function ConsistencyDetail({ consistency }) {
  return (
    <section>
      <DetailHeading title="Consistency (individual)" value={consistency?.mark} max={30} />
      {!consistency ? (
        <Pending>Consistency marks have not been published yet.</Pending>
      ) : (
        <>
          <table className="mt-2 w-full text-left text-sm">
            <tbody>
              <tr className="border-b border-surface-border">
                <th scope="row" className="py-2 pr-4 font-normal text-ink-muted">Number of commits</th>
                <td className="py-2 text-right font-medium text-ink">{formatMark(consistency.commits)}</td>
              </tr>
              <tr className="border-b border-surface-border">
                <th scope="row" className="py-2 pr-4 font-normal text-ink-muted">Active days</th>
                <td className="py-2 text-right font-medium text-ink">{formatMark(consistency.activeDays)}</td>
              </tr>
              <tr className="border-b border-surface-border">
                <th scope="row" className="py-2 pr-4 font-normal text-ink-muted">Back-dated commits</th>
                <td className="py-2 text-right font-medium text-ink">
                  {consistency.backDated === null ? "Not Evaluated" : consistency.backDated ? "Yes" : "No"}
                </td>
              </tr>
              <tr>
                <th scope="row" className="py-2 pr-4 font-normal text-ink-muted">Marks</th>
                <td className="py-2 text-right font-medium text-ink">
                  <Score value={consistency.mark} max={30} />
                </td>
              </tr>
            </tbody>
          </table>
          {consistency.remarks && (
            <div className="mt-3 rounded-md bg-surface-subtle p-3">
              <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-ink-muted">Remarks</p>
              <Paragraphs text={consistency.remarks} />
            </div>
          )}
        </>
      )}
    </section>
  );
}

function ProjectDetail({ project }) {
  // The instructor can give one member a different mark from the team's; the
  // criteria below are always the team's, so label both totals in that case.
  const hasOwnMark = hasValue(project?.teamTotal) && project.total !== project.teamTotal;
  return (
    <section>
      <DetailHeading title={hasOwnMark ? "Project (individual mark)" : "Project (team mark)"} value={project?.total} max={30} />
      {!project ? (
        <Pending>Project marks have not been published yet.</Pending>
      ) : (
        <>
          <dl className="mt-3 grid grid-cols-1 gap-x-4 gap-y-2 text-sm sm:grid-cols-[9rem_1fr]">
            <dt className="text-ink-muted">Team ID</dt>
            <dd className="text-ink">{project.teamId || "—"}</dd>
            <dt className="text-ink-muted">Repository</dt>
            <dd className="min-w-0 break-all">
              {project.repo ? (
                <a href={project.repo} target="_blank" rel="noopener noreferrer" className="text-accent hover:underline">
                  {project.repo}
                </a>
              ) : (
                "—"
              )}
            </dd>
            <dt className="text-ink-muted">What the project is</dt>
            <dd className="text-ink">{project.description || "—"}</dd>
            <dt className="text-ink-muted">Tech stack</dt>
            <dd className="text-ink">{project.techStack || "—"}</dd>
          </dl>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[32rem] text-left text-sm">
              <thead className="border-b border-surface-border text-xs uppercase tracking-wide text-ink-muted">
                <tr>
                  <th className="py-2 pr-4 font-medium">Criterion</th>
                  <th className="py-2 pr-4 font-medium whitespace-nowrap">Marks</th>
                  <th className="py-2 font-medium">Feedback</th>
                </tr>
              </thead>
              <tbody>
                {project.criteria.map((criterion) => (
                  <tr key={criterion.label} className="border-b border-surface-border align-top">
                    <td className="py-2 pr-4 text-ink">{criterion.label}</td>
                    <td className="py-2 pr-4 font-medium text-ink whitespace-nowrap">
                      {hasValue(criterion.score) ? `${criterion.score} / ${criterion.max}` : "—"}
                    </td>
                    <td className="py-2 whitespace-pre-line text-ink">{criterion.feedback || "—"}</td>
                  </tr>
                ))}
                {hasOwnMark && (
                  <tr className="border-b border-surface-border">
                    <td className="py-2 pr-4 text-ink">Team Total</td>
                    <td className="py-2 pr-4 font-medium text-ink whitespace-nowrap">
                      <Score value={project.teamTotal} max={30} />
                    </td>
                    <td />
                  </tr>
                )}
                <tr>
                  <td className="py-2 pr-4 font-semibold text-ink">
                    {hasOwnMark ? "Individual Project Mark" : "Project Total"}
                  </td>
                  <td className="py-2 pr-4 font-semibold text-ink whitespace-nowrap">
                    <Score value={project.total} max={30} />
                  </td>
                  <td />
                </tr>
              </tbody>
            </table>
          </div>

          {project.remarks && (
            <div className="mt-3 rounded-md bg-surface-subtle p-3">
              <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-ink-muted">Project Remarks</p>
              <Paragraphs text={project.remarks} />
            </div>
          )}
          {project.combinedFeedback && (
            <div className="mt-3 rounded-md bg-surface-subtle p-3">
              <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-ink-muted">Project Feedback by Section</p>
              <Paragraphs text={project.combinedFeedback} />
            </div>
          )}
        </>
      )}
    </section>
  );
}

function VideoDetail({ video }) {
  return (
    <section>
      <DetailHeading title={video ? `Video (${video.source})` : "Video"} value={video?.total} max={40} />
      {!video ? (
        <Pending>Your video has not been graded yet.</Pending>
      ) : (
        <>
          <table className="mt-2 w-full text-left text-sm">
            <tbody>
              {video.questions.map((question) => (
                <tr key={question.label} className="border-b border-surface-border">
                  <th scope="row" className="py-2 pr-4 font-normal text-ink-muted">{question.label}</th>
                  <td className="py-2 text-right font-medium text-ink">
                    {hasValue(question.score) ? `${question.score} / ${question.max}` : "—"}
                  </td>
                </tr>
              ))}
              <tr>
                <th scope="row" className="py-2 pr-4 text-left font-semibold text-ink">Video Total</th>
                <td className="py-2 text-right font-semibold text-ink">
                  <Score value={video.total} max={40} />
                </td>
              </tr>
            </tbody>
          </table>
          {video.questionFeedback && (
            <div className="mt-3 rounded-md bg-surface-subtle p-3">
              <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-ink-muted">Question-wise Feedback</p>
              <Paragraphs text={video.questionFeedback} />
            </div>
          )}
          {video.detailedFeedback && (
            <div className="mt-3 rounded-md bg-surface-subtle p-3">
              <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-ink-muted">Detailed Feedback</p>
              <Paragraphs text={video.detailedFeedback} />
            </div>
          )}
        </>
      )}
    </section>
  );
}

function MajorProjectDetail({ majorProject, loading, error }) {
  if (loading) {
    return <p className="text-sm text-ink-muted">Loading Major Project marks...</p>;
  }
  if (error) {
    return <p className="text-sm text-danger">Unable to load Major Project marks. Please try again.</p>;
  }
  return (
    <div className="space-y-6">
      <p className="text-xs text-ink-muted">
        Consistency /30 + Project /30 + Video /40 ={" "}
        <span className="font-medium text-ink">
          {hasValue(majorProject?.total100) ? `${majorProject.total100} / 100` : "Grading in progress"}
        </span>
        , weighted to 15.
      </p>
      <ConsistencyDetail consistency={majorProject?.consistency} />
      <ProjectDetail project={majorProject?.project} />
      <VideoDetail video={majorProject?.video} />
    </div>
  );
}

// Terminal / Desktop / Mobile: one table of rubric components, then the
// written feedback. Staff also see the reviewer's own remarks.
function ProjectBreakdownDetail({ breakdown, showStaffRemarks }) {
  return (
    <div className="space-y-4">
      {breakdown.repo && (
        <p className="text-sm">
          <span className="text-ink-muted">Repository: </span>
          <a href={breakdown.repo} target="_blank" rel="noopener noreferrer" className="break-all text-accent hover:underline">
            {breakdown.repo}
          </a>
        </p>
      )}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-surface-border text-xs uppercase tracking-wide text-ink-muted">
            <tr>
              <th className="py-2 pr-4 font-medium">Component</th>
              <th className="py-2 text-right font-medium whitespace-nowrap">Marks</th>
            </tr>
          </thead>
          <tbody>
            {breakdown.components.map((component) => (
              <tr key={component.label} className="border-b border-surface-border">
                <td className="py-2 pr-4 text-ink">{component.label}</td>
                <td className="py-2 text-right font-medium text-ink whitespace-nowrap">
                  {hasValue(component.score) ? `${component.score} / ${component.max}` : "—"}
                </td>
              </tr>
            ))}
            <tr>
              <td className="py-2 pr-4 font-semibold text-ink">Total</td>
              <td className="py-2 text-right font-semibold text-ink whitespace-nowrap">
                {hasValue(breakdown.total) ? `${breakdown.total} / ${breakdown.totalMax}` : "—"}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      {breakdown.remarks && (
        <div className="rounded-md bg-surface-subtle p-3">
          <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-ink-muted">Feedback</p>
          <Paragraphs text={breakdown.remarks} />
        </div>
      )}
      {showStaffRemarks && (
        <div className="rounded-md border border-dashed border-surface-border p-3">
          <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-ink-muted">Reviewer remarks (staff only)</p>
          {breakdown.staffRemarks ? <Paragraphs text={breakdown.staffRemarks} /> : <p className="text-sm text-ink-muted">None.</p>}
        </div>
      )}
    </div>
  );
}

function ChevronIcon({ open }) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="currentColor"
      aria-hidden="true"
      className={`h-4 w-4 shrink-0 text-ink-muted transition-transform duration-150 ${open ? "rotate-180" : ""}`}
    >
      <path
        fillRule="evenodd"
        d="M5.23 7.21a.75.75 0 011.06.02L10 11.06l3.71-3.83a.75.75 0 111.08 1.04l-4.25 4.39a.75.75 0 01-1.08 0L5.21 8.27a.75.75 0 01.02-1.06z"
        clipRule="evenodd"
      />
    </svg>
  );
}

function MarkCell({ row, majorProjectLoading, majorProjectError }) {
  // Without a portal team, only the evaluation sheets can say whether a
  // student has a group mark. Until they load, a blank individual mark is
  // unknown, not "Not Evaluated".
  const needsMajorProject = row.expandable || (row.key === "majorProject" && !hasValue(row.value));
  if (needsMajorProject && majorProjectLoading) {
    return "Loading...";
  }
  if (needsMajorProject && majorProjectError) {
    return "Unavailable";
  }
  return (
    <>
      {formatMark(row.value, row.pendingLabel)}
      {hasValue(row.value) && row.max !== null ? ` / ${row.max}` : ""}
    </>
  );
}

function StudentMarksTable({
  marks,
  marksError,
  viva,
  vivaError,
  majorProject,
  majorProjectLoading,
  majorProjectError,
  breakdowns,
  showStaffRemarks = false,
}) {
  const [openRow, setOpenRow] = useState(null);
  const { projectRows, grandTotal, grandTotalMax } = marksSummary(marks, viva, majorProject);
  const vivaRows = viva ? VIVA_MARK_ROWS.map((row) => ({ ...row, value: viva[row.key] })) : null;

  return (
    <table className="w-full text-left text-sm">
      <thead className="border-b border-surface-border text-xs uppercase tracking-wide text-ink-muted">
        <tr>
          <th className="py-2 font-medium">Component</th>
          <th className="py-2 text-right font-medium">Marks</th>
        </tr>
      </thead>
      <tbody>
        {projectRows ? (
          projectRows.map((row) => {
            const breakdown = breakdowns?.[row.key] || null;
            const canExpand = row.expandable || Boolean(breakdown);
            const isOpen = openRow === row.key;
            const detailId = `marks-detail-${row.key}`;
            return [
              <tr key={row.key} className="border-b border-surface-border last:border-0">
                <td className="py-3 text-ink">
                  {canExpand ? (
                    <button
                      type="button"
                      onClick={() => setOpenRow(isOpen ? null : row.key)}
                      aria-expanded={isOpen}
                      aria-controls={detailId}
                      className="inline-flex items-center gap-1.5 rounded font-medium text-accent hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                    >
                      {row.label}
                      <ChevronIcon open={isOpen} />
                      <span className="sr-only">{isOpen ? "Hide details" : "Show details"}</span>
                    </button>
                  ) : (
                    row.label
                  )}
                </td>
                <td className="py-3 text-right font-medium text-ink">
                  <MarkCell row={row} majorProjectLoading={majorProjectLoading} majorProjectError={majorProjectError} />
                </td>
              </tr>,
              canExpand && isOpen && (
                <tr key={`${row.key}-detail`} id={detailId} className="border-b border-surface-border">
                  <td colSpan={2} className="bg-surface-subtle/50 px-3 py-4 sm:px-4">
                    {row.expandable ? (
                      <MajorProjectDetail
                        majorProject={majorProject}
                        loading={majorProjectLoading}
                        error={majorProjectError}
                      />
                    ) : (
                      <ProjectBreakdownDetail breakdown={breakdown} showStaffRemarks={showStaffRemarks} />
                    )}
                  </td>
                </tr>
              ),
            ];
          })
        ) : (
          <tr>
            <td colSpan={2} className={`py-3 text-sm ${marksError ? "text-danger" : "text-ink-muted"}`}>
              {marksError ? "Unable to load project marks. Please try again." : "Loading project marks..."}
            </td>
          </tr>
        )}

        {vivaRows ? (
          vivaRows.map((row) => (
            <tr key={row.key} className="border-b border-surface-border last:border-0">
              <td className="py-3 text-ink">{row.label}</td>
              <td className="py-3 text-right font-medium text-ink">
                {formatMark(row.value)}
                {hasValue(row.value) ? ` / ${row.max}` : ""}
              </td>
            </tr>
          ))
        ) : (
          <tr>
            <td colSpan={2} className={`py-3 text-sm ${vivaError ? "text-danger" : "text-ink-muted"}`}>
              {vivaError ? "Unable to load viva marks. Please try again." : "Loading viva marks..."}
            </td>
          </tr>
        )}

        {projectRows && vivaRows && (
          <tr>
            <td className="py-3 font-semibold text-ink">Total</td>
            <td className="py-3 text-right font-semibold text-ink">
              {formatMark(grandTotal)}
              {grandTotal !== null ? ` / ${grandTotalMax}` : ""}
            </td>
          </tr>
        )}
      </tbody>
    </table>
  );
}

export default StudentMarksTable;
