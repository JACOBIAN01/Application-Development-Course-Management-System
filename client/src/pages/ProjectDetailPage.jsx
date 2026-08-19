import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { getProject, getProjectTimeline } from "../api/projects";
import StatusBadge from "../components/StatusBadge";
import Timeline from "../components/Timeline";
import CommitDetailModal from "../components/CommitDetailModal";

function ProjectDetailPage() {
  const { projectId } = useParams();
  const [project, setProject] = useState(null);
  const [projectError, setProjectError] = useState(null);
  const [weeks, setWeeks] = useState(null);
  const [timelineError, setTimelineError] = useState(null);
  const [selectedSha, setSelectedSha] = useState(null);

  useEffect(() => {
    getProject(projectId)
      .then((data) => setProject(data.project))
      .catch((err) => setProjectError(err.message));

    getProjectTimeline(projectId)
      .then((data) => setWeeks(data.weeks))
      .catch((err) => setTimelineError(err.message));
  }, [projectId]);

  return (
    <div className="min-h-screen bg-surface-subtle">
      <header className="border-b border-surface-border bg-white">
        <div className="mx-auto max-w-5xl px-6 py-4">
          <Link to="/" className="text-sm font-medium text-accent hover:underline">
            ← Back to Dashboard
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-6 py-8">
        {projectError && (
          <p className="text-sm text-danger">Unable to load this project. Please try again.</p>
        )}

        {!projectError && !project && <p className="text-sm text-ink-muted">Loading project...</p>}

        {project && (
          <>
            <div className="flex items-center justify-between gap-3">
              <h1 className="text-xl font-semibold text-ink">{project.type}</h1>
              <StatusBadge status={project.status} />
            </div>

            <section className="mt-6 rounded-md border border-surface-border bg-white p-5">
              <h2 className="text-sm font-semibold text-ink">Problem Statement</h2>
              {project.problemStatement ? (
                <>
                  <p className="mt-2 text-sm font-medium text-ink">{project.problemStatement.title}</p>
                  <p className="mt-1 text-sm text-ink-muted">{project.problemStatement.description}</p>
                </>
              ) : (
                <p className="mt-2 text-sm text-ink-muted">
                  No problem statement selected yet. Select one from the{" "}
                  <Link to="/" className="text-accent hover:underline">
                    dashboard
                  </Link>
                  .
                </p>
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
                      "Not yet synchronized"
                    )}
                  </p>
                </>
              ) : (
                <p className="mt-2 text-sm text-ink-muted">
                  No repository submitted yet. Submit one from the{" "}
                  <Link to="/" className="text-accent hover:underline">
                    dashboard
                  </Link>
                  .
                </p>
              )}
            </section>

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
