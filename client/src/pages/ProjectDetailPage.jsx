import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { getProject, getProjectTimeline, getExecutableDownloadUrl } from "../api/projects";
import { getDeadlines, getMajorProjectRubric } from "../api/settings";
import { getTeam, updateTeamMarks } from "../api/teams";
import { useAuth } from "../context/AuthContext";
import AppHeader from "../components/AppHeader";
import StatusBadge from "../components/StatusBadge";
import DeadlineBadge from "../components/DeadlineBadge";
import Timeline from "../components/Timeline";
import CommitDetailModal from "../components/CommitDetailModal";
import CampusBadge from "../components/CampusBadge";
import TeamCommitBreakdown from "../components/TeamCommitBreakdown";
import { formatMark } from "../utils/marks";
import { ROLES } from "../constants/roles";

const EXECUTABLE_PROJECT_TYPES = ["Desktop Application", "Mobile Application"];

// Rubric-driven: one row per current Settings.majorProjectRubric component
// plus Final Marks. Admin/teacher get an editable form (saved via
// teamService.updateTeamMarks, which mirrors immediately to the Group
// Project MasterSheet); a student sees the same data read-only.
function TeamMarksSection({ team, rubric, canEdit, onSaved }) {
  const [draft, setDraft] = useState(() => ({ ...team.marks.components }));
  const [finalDraft, setFinalDraft] = useState(team.marks.final);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setSuccess(false);
    try {
      const data = await updateTeamMarks(team.id, { components: draft, final: finalDraft });
      onSaved(data.team);
      setSuccess(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  if (!canEdit) {
    return (
      <dl className="space-y-2">
        {rubric.map((component) => (
          <div key={component.key} className="flex items-center justify-between text-sm">
            <dt className="text-ink-muted">{component.label}</dt>
            <dd className="font-medium text-ink">
              {formatMark(team.marks.components[component.key])}
              {component.maxMarks !== null ? ` / ${component.maxMarks}` : ""}
            </dd>
          </div>
        ))}
        <div className="flex items-center justify-between border-t border-surface-border pt-2 text-sm">
          <dt className="font-semibold text-ink">Final Marks</dt>
          <dd className="font-semibold text-ink">{formatMark(team.marks.final)}</dd>
        </div>
      </dl>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      {rubric.map((component) => (
        <div key={component.key} className="flex items-center justify-between gap-3">
          <label htmlFor={`rubric-${component.key}`} className="text-sm text-ink">
            {component.label}
            {component.maxMarks !== null ? ` (out of ${component.maxMarks})` : ""}
          </label>
          <input
            id={`rubric-${component.key}`}
            type="number"
            value={draft[component.key] ?? ""}
            onChange={(event) =>
              setDraft((prev) => ({
                ...prev,
                [component.key]: event.target.value === "" ? null : Number(event.target.value),
              }))
            }
            className="w-24 rounded-md border border-surface-border px-2 py-1 text-sm text-ink focus:border-accent focus:outline-none"
          />
        </div>
      ))}

      <div className="flex items-center justify-between gap-3 border-t border-surface-border pt-3">
        <label htmlFor="rubric-final" className="text-sm font-semibold text-ink">
          Final Marks
        </label>
        <input
          id="rubric-final"
          type="number"
          value={finalDraft ?? ""}
          onChange={(event) => setFinalDraft(event.target.value === "" ? null : Number(event.target.value))}
          className="w-24 rounded-md border border-surface-border px-2 py-1 text-sm text-ink focus:border-accent focus:outline-none"
        />
      </div>

      {error && <p className="text-sm text-danger">{error}</p>}
      {success && <p className="text-sm text-success">Marks saved and synced to the sheet.</p>}

      <button
        type="submit"
        disabled={saving}
        className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-primary/90 disabled:opacity-60"
      >
        {saving ? "Saving..." : "Save Marks"}
      </button>
    </form>
  );
}

function ProjectDetailPage() {
  const { projectId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [project, setProject] = useState(null);
  const [student, setStudent] = useState(null);
  const [projectError, setProjectError] = useState(null);
  const [weeks, setWeeks] = useState(null);
  const [timelineError, setTimelineError] = useState(null);
  const [selectedSha, setSelectedSha] = useState(null);
  const [deadlines, setDeadlines] = useState({});
  const [teamDetails, setTeamDetails] = useState(null);
  const [rubric, setRubric] = useState(null);

  useEffect(() => {
    // Deadlines depend on the project owner's campus, so this fetch is
    // sequenced after getProject resolves (rather than fired in parallel)
    // to get the owning student's id - resolving deadlines for the
    // viewer's own campus would be wrong when a teacher/admin is viewing
    // another student's project.
    getProject(projectId)
      .then((data) => {
        setProject(data.project);
        setStudent(data.student);
        getDeadlines({ studentId: data.student.id })
          .then((deadlinesData) => setDeadlines(deadlinesData.deadlines))
          .catch(() => {
            // Deadlines are informational - a failure here shouldn't block
            // the rest of the page from loading.
          });

        if (data.project.team) {
          getTeam(data.project.team.id)
            .then((teamData) => setTeamDetails(teamData.team))
            .catch(() => {
              // Marks/breakdown are supplementary - a failure here
              // shouldn't block the rest of the page from loading.
            });
          getMajorProjectRubric()
            .then((rubricData) => setRubric(rubricData.rubric))
            .catch(() => {});
        }
      })
      .catch((err) => setProjectError(err.message));

    getProjectTimeline(projectId)
      .then((data) => setWeeks(data.weeks))
      .catch((err) => setTimelineError(err.message));
  }, [projectId]);

  const canEditMarks = user?.role === ROLES.ADMIN || user?.role === ROLES.TEACHER;

  return (
    <div className="min-h-screen bg-surface-subtle">
      <AppHeader
        back={
          <button onClick={() => navigate(-1)} className="text-sm font-medium text-accent hover:underline">
            ← Back
          </button>
        }
      />

      <main className="mx-auto max-w-5xl px-6 py-8">
        {projectError && (
          <p className="text-sm text-danger">Unable to load this project. Please try again.</p>
        )}

        {!projectError && !project && <p className="text-sm text-ink-muted">Loading project...</p>}

        {project && (
          <>
            <div className="flex items-center justify-between gap-3">
              <h1 className="text-xl font-semibold text-ink">{project.type}</h1>
              <div className="flex items-center gap-2">
                <DeadlineBadge deadline={deadlines[project.type]} />
                <StatusBadge status={project.status} />
              </div>
            </div>

            {student && (
              <section className="mt-6 rounded-md border border-surface-border bg-white p-5">
                <h2 className="text-sm font-semibold text-ink">Student</h2>
                <div className="mt-2 flex items-center gap-2">
                  <p className="text-sm font-medium text-ink">{student.name}</p>
                  <CampusBadge campus={student.campus} />
                </div>
                <p className="mt-1 text-xs text-ink-muted">
                  {student.email} · URN {student.urn || "—"}
                </p>
              </section>
            )}

            <section className="mt-4 rounded-md border border-surface-border bg-white p-5">
              <h2 className="text-sm font-semibold text-ink">Problem Statement</h2>
              {project.problemStatement ? (
                <>
                  <p className="mt-2 text-sm font-medium text-ink">{project.problemStatement.title}</p>
                  <p className="mt-1 text-sm text-ink-muted">{project.problemStatement.description}</p>
                </>
              ) : (
                <p className="mt-2 text-sm text-ink-muted">No problem statement selected yet.</p>
              )}
            </section>

            {!project.team && project.pendingGroup && (
              <section className="mt-4 rounded-md border border-surface-border bg-white p-5">
                <h2 className="text-sm font-semibold text-ink">Team</h2>
                <p className="mt-2 text-sm text-ink-muted">
                  Waiting for all of {project.pendingGroup.groupName}'s members to register before your team is
                  formed.
                </p>
                <ul className="mt-2 space-y-1">
                  {project.pendingGroup.members.map((member) => (
                    <li key={member.name} className="flex items-center justify-between gap-2 text-xs text-ink-muted">
                      <span>{member.name}</span>
                      <span className={member.registered ? "text-success" : "text-ink-muted"}>
                        {member.registered ? "Registered" : "Not registered yet"}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <section className="mt-4 rounded-md border border-surface-border bg-white p-5">
              <h2 className="text-sm font-semibold text-ink">Repository</h2>
              {project.team && (
                <p className="mt-1 text-xs text-ink-muted">
                  Shared team repository - team: {project.team.members.map((member) => member.name).join(" and ")}
                </p>
              )}
              {project.repository ? (
                <>
                  <a
                    href={project.repository.url}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-2 block text-sm text-accent hover:underline"
                  >
                    {project.repository.url}
                  </a>
                  <p className="mt-1 text-xs text-ink-muted">
                    {project.lastSyncStatus === "error" ? (
                      <span className="text-danger">Unable to synchronize repository.</span>
                    ) : project.lastSyncedAt ? (
                      `Last synced ${new Date(project.lastSyncedAt).toLocaleString()}`
                    ) : (
                      "Not yet synchronized — synced automatically by the platform on the configured schedule, no action needed"
                    )}
                  </p>
                </>
              ) : (
                <p className="mt-2 text-sm text-ink-muted">No repository submitted yet.</p>
              )}
            </section>

            <section className="mt-4 rounded-md border border-surface-border bg-white p-5">
              <h2 className="text-sm font-semibold text-ink">AI Chat History</h2>
              {project.aiChatHistoryLink ? (
                <a
                  href={project.aiChatHistoryLink.url}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-2 block text-sm text-accent hover:underline"
                >
                  {project.aiChatHistoryLink.url}
                </a>
              ) : (
                <p className="mt-2 text-sm text-ink-muted">No AI chat history link submitted yet.</p>
              )}
            </section>

            {EXECUTABLE_PROJECT_TYPES.includes(project.type) && (
              <section className="mt-4 rounded-md border border-surface-border bg-white p-5">
                <h2 className="text-sm font-semibold text-ink">Executable</h2>
                {project.executable ? (
                  <>
                    <a
                      href={getExecutableDownloadUrl(project.id)}
                      className="mt-2 block text-sm text-accent hover:underline"
                    >
                      {project.executable.filename}
                    </a>
                    <p className="mt-1 text-xs text-ink-muted">
                      Submitted {new Date(project.executable.submittedAt).toLocaleString()}
                    </p>
                  </>
                ) : (
                  <p className="mt-2 text-sm text-ink-muted">No executable submitted yet.</p>
                )}
              </section>
            )}

            {project.team && (
              <section className="mt-4 rounded-md border border-surface-border bg-white p-5">
                <h2 className="text-sm font-semibold text-ink">Commit Activity by Member</h2>
                <div className="mt-3">
                  <TeamCommitBreakdown teamId={project.team.id} />
                </div>
              </section>
            )}

            {project.team && teamDetails && rubric && (
              <section className="mt-4 rounded-md border border-surface-border bg-white p-5">
                <h2 className="text-sm font-semibold text-ink">Marks</h2>
                {rubric.length === 0 ? (
                  <p className="mt-2 text-sm text-ink-muted">No marking rubric has been configured yet.</p>
                ) : (
                  <div className="mt-3">
                    <TeamMarksSection
                      team={teamDetails}
                      rubric={rubric}
                      canEdit={canEditMarks}
                      onSaved={setTeamDetails}
                    />
                  </div>
                )}
              </section>
            )}

            <section className="mt-4 rounded-md border border-surface-border bg-white p-5">
              <h2 className="text-sm font-semibold text-ink">Official Timeline</h2>
              {timelineError && (
                <p className="mt-2 text-sm text-danger">Unable to load the timeline. Please try again.</p>
              )}
              {!timelineError && !weeks && <p className="mt-2 text-sm text-ink-muted">Loading timeline...</p>}
              {weeks && <Timeline weeks={weeks} onSelectCommit={setSelectedSha} />}
            </section>
          </>
        )}
      </main>

      {selectedSha && (
        <CommitDetailModal
          projectId={projectId}
          sha={selectedSha}
          onClose={() => setSelectedSha(null)}
        />
      )}
    </div>
  );
}

export default ProjectDetailPage;
