import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { listProjects } from "../api/projects";
import { getMyMarks, getMyMajorProjectMarks } from "../api/marks";
import { getMyVivaMarks } from "../api/viva";
import { formatMark } from "../utils/marks";
import { marksSummary } from "../components/StudentMarksTable";
import AppHeader from "../components/AppHeader";
import RoleBadge from "../components/RoleBadge";
import CampusBadge from "../components/CampusBadge";
import StatusBadge from "../components/StatusBadge";
import StatCard from "../components/StatCard";
import EmailEditModal from "../components/EmailEditModal";
import UrnEditModal from "../components/UrnEditModal";
import { ROLES } from "../constants/roles";
import { COOKIE_BLOCKED_MESSAGE, isMissingAuthCookie } from "../utils/authError";

function getInitials(name) {
  if (!name) return "?";
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0])
    .join("")
    .toUpperCase();
}

function ProfilePage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const isStudent = user?.role === ROLES.STUDENT;
  const needsCampusEmail = isStudent && !user?.campus;
  const needsUrn = isStudent && !user?.urn;
  let profileWarningMessage = null;
  if (needsCampusEmail && needsUrn) {
    profileWarningMessage = "Please update your email to your official campus email and add your URN Number.";
  } else if (needsCampusEmail) {
    profileWarningMessage = "Please edit your email to your official campus email.";
  } else if (needsUrn) {
    profileWarningMessage = "Please add your URN Number below.";
  }

  const [showEmailModal, setShowEmailModal] = useState(false);
  const [showUrnModal, setShowUrnModal] = useState(false);
  const [projects, setProjects] = useState(null);
  const [projectsError, setProjectsError] = useState(null);
  const [marks, setMarks] = useState(null);
  const [viva, setViva] = useState(null);
  const [marksError, setMarksError] = useState(null);
  const [majorProject, setMajorProject] = useState(null);

  useEffect(() => {
    if (!isStudent) {
      return;
    }

    listProjects()
      .then((data) => setProjects(data.projects))
      .catch((err) => setProjectsError(err.message));

    Promise.all([getMyMarks(), getMyVivaMarks()])
      .then(async ([marksData, vivaData]) => {
        // The group Major Project mark is part of the total for team
        // students; if it can't be read, the total just stays "—".
        if (marksData.marks.isCapstoneTeamed) {
          const majorProjectData = await getMyMajorProjectMarks().catch(() => null);
          setMajorProject(majorProjectData?.majorProject ?? null);
        }
        setMarks(marksData.marks);
        setViva(vivaData.viva);
      })
      .catch((err) => setMarksError(err.message));
  }, [isStudent]);

  const { grandTotal, grandTotalMax } = marksSummary(marks, viva, majorProject);
  const totalCommits = projects?.reduce((sum, project) => sum + project.commitCount, 0) ?? 0;

  const identityCard = (
    <div className="rounded-lg border border-surface-border bg-white p-6 shadow-card">
      <div className="flex h-16 w-16 items-center justify-center rounded-full bg-primary text-xl font-semibold text-white">
        {getInitials(user?.name)}
      </div>

      <h1 className="mt-4 text-lg font-semibold text-ink">{user?.name}</h1>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <RoleBadge role={user?.role} />
        {isStudent && <CampusBadge campus={user?.campus} />}
      </div>

      <div className="mt-4 space-y-3 border-t border-surface-border pt-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Email</p>
          <div className="mt-1 flex items-start justify-between gap-2">
            <p className="break-all text-sm text-ink-muted">{user?.email}</p>
            <button
              type="button"
              onClick={() => setShowEmailModal(true)}
              className="shrink-0 text-xs font-medium text-accent hover:underline"
            >
              Edit
            </button>
          </div>
        </div>

        {isStudent && (
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">URN</p>
            <div className="mt-1 flex items-start justify-between gap-2">
              <p className="text-sm text-ink-muted">{user?.urn || "—"}</p>
              <button
                type="button"
                onClick={() => setShowUrnModal(true)}
                className="shrink-0 text-xs font-medium text-accent hover:underline"
              >
                {user?.urn ? "Edit" : "Add"}
              </button>
            </div>
          </div>
        )}
      </div>

      {profileWarningMessage && (
        <p className="mt-4 border-t border-surface-border pt-4 text-xs font-medium text-warning">
          {profileWarningMessage}
        </p>
      )}
    </div>
  );

  return (
    <div className="min-h-screen bg-surface-subtle">
      <AppHeader
        back={
          <button onClick={() => navigate(-1)} className="text-sm font-medium text-accent hover:underline">
            ← Back
          </button>
        }
      />

      <main className="mx-auto max-w-4xl px-6 py-8">
        {isStudent ? (
          <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
            <aside className="w-full lg:w-72 lg:shrink-0">{identityCard}</aside>

            <div className="min-w-0 flex-1 space-y-6">
              {projects && marks && viva && (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <StatCard label="Projects" value={projects.length} />
                  <StatCard label="Total Commits" value={totalCommits} />
                  <StatCard
                    label="Marks"
                    value={grandTotal !== null ? `${formatMark(grandTotal)} / ${grandTotalMax}` : "—"}
                  />
                </div>
              )}

              <section className="rounded-lg border border-surface-border bg-white p-6 shadow-card">
                <h2 className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Projects</h2>

                {projectsError && (
                  <p className="mt-3 text-sm text-danger">
                    {isMissingAuthCookie(projectsError)
                      ? COOKIE_BLOCKED_MESSAGE
                      : "Unable to load projects. Please try again."}
                  </p>
                )}
                {!projectsError && !projects && <p className="mt-3 text-sm text-ink-muted">Loading projects...</p>}

                {projects && (
                  <ul className="mt-2 divide-y divide-surface-border">
                    {projects.map((project) => (
                      <li key={project.id}>
                        <Link
                          to={`/projects/${project.id}`}
                          className="flex items-center justify-between gap-2 py-3 text-sm transition-colors hover:text-accent"
                        >
                          <span className="flex items-center gap-2">
                            <span className="text-ink">{project.type}</span>
                            <StatusBadge status={project.status} />
                          </span>
                          <span className="shrink-0 text-ink-muted">
                            {project.commitCount} commit{project.commitCount === 1 ? "" : "s"}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className="rounded-lg border border-surface-border bg-white p-6 shadow-card">
                <h2 className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Marks</h2>

                {marksError && (
                  <p className="mt-3 text-sm text-danger">
                    {isMissingAuthCookie(marksError) ? COOKIE_BLOCKED_MESSAGE : "Unable to load marks. Please try again."}
                  </p>
                )}
                {!marksError && (!marks || !viva) && (
                  <p className="mt-3 text-sm text-ink-muted">Loading marks...</p>
                )}

                {marks && viva && (
                  <div className="mt-3 flex items-center justify-between">
                    <span className="text-sm font-medium text-ink">Total</span>
                    <span className="text-sm font-semibold text-ink">
                      {formatMark(grandTotal)}
                      {grandTotal !== null ? ` / ${grandTotalMax}` : ""}
                    </span>
                  </div>
                )}

                <Link to="/marks" className="mt-4 inline-block text-sm font-medium text-accent hover:underline">
                  View Full Marks Portal →
                </Link>
              </section>
            </div>
          </div>
        ) : (
          <div className="mx-auto max-w-md">{identityCard}</div>
        )}
      </main>

      {showEmailModal && <EmailEditModal onClose={() => setShowEmailModal(false)} />}
      {showUrnModal && <UrnEditModal onClose={() => setShowUrnModal(false)} />}
    </div>
  );
}

export default ProfilePage;
