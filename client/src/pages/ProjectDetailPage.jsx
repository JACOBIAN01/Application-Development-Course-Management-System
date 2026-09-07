import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { getProject, getProjectTimeline, getExecutableDownloadUrl } from "../api/projects";
import { getDeadlines } from "../api/settings";
import AppHeader from "../components/AppHeader";
import StatusBadge from "../components/StatusBadge";
import DeadlineBadge from "../components/DeadlineBadge";
import Timeline from "../components/Timeline";
import CommitDetailModal from "../components/CommitDetailModal";
import CampusBadge from "../components/CampusBadge";

const EXECUTABLE_PROJECT_TYPES = ["Desktop Application", "Mobile Application"];

function ProjectDetailPage() {
  const { projectId } = useParams();
  const navigate = useNavigate();
  const [project, setProject] = useState(null);
  const [student, setStudent] = useState(null);
  const [projectError, setProjectError] = useState(null);
  const [weeks, setWeeks] = useState(null);
  const [timelineError, setTimelineError] = useState(null);
  const [selectedSha, setSelectedSha] = useState(null);
  const [deadlines, setDeadlines] = useState({});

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
      })
      .catch((err) => setProjectError(err.message));

    getProjectTimeline(projectId)
      .then((data) => setWeeks(data.weeks))
      .catch((err) => setTimelineError(err.message));
  }, [projectId]);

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

            <section className="mt-4 rounded-md border border-surface-border bg-white p-5">
              <h2 className="text-sm font-semibold text-ink">Repository</h2>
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
