import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { listProjects } from "../api/projects";
import { getMyMarks } from "../api/marks";
import { getMyVivaMarks } from "../api/viva";
import { GRAND_TOTAL_MAX, formatMark, computeGrandTotal } from "../utils/marks";
import AppHeader from "../components/AppHeader";
import RoleBadge from "../components/RoleBadge";
import CampusBadge from "../components/CampusBadge";
import EmailEditModal from "../components/EmailEditModal";
import UrnEditModal from "../components/UrnEditModal";
import { ROLES } from "../constants/roles";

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

  useEffect(() => {
    if (!isStudent) {
      return;
    }

    listProjects()
      .then((data) => setProjects(data.projects))
      .catch((err) => setProjectsError(err.message));

    Promise.all([getMyMarks(), getMyVivaMarks()])
      .then(([marksData, vivaData]) => {
        setMarks(marksData.marks);
        setViva(vivaData.viva);
      })
      .catch((err) => setMarksError(err.message));
  }, [isStudent]);

  const grandTotal = computeGrandTotal(marks, viva);

  return (
    <div className="min-h-screen bg-surface-subtle">
      <AppHeader
        back={
          <button onClick={() => navigate(-1)} className="text-sm font-medium text-accent hover:underline">
            ← Back
          </button>
        }
      />

      <main className="mx-auto max-w-2xl px-6 py-8">
        <div className="space-y-8">
          <section className="rounded-md border border-surface-border bg-white p-6">
            <h1 className="text-xl font-semibold text-ink">{user?.name}</h1>
            <p className="mt-1 text-sm text-ink-muted">{user?.email}</p>

            <div className="mt-4 flex items-center gap-2">
              <RoleBadge role={user?.role} />
              {isStudent && <CampusBadge campus={user?.campus} />}
            </div>

            {isStudent && <p className="mt-3 text-sm text-ink-muted">URN: {user?.urn || "—"}</p>}

            {profileWarningMessage && (
              <p className="mt-3 text-xs font-medium text-warning">{profileWarningMessage}</p>
            )}

            <div className="mt-5 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setShowEmailModal(true)}
                className="rounded-md border border-surface-border px-4 py-2 text-sm font-medium text-ink transition-colors hover:border-accent hover:text-accent"
              >
                Edit Email
              </button>
              {isStudent && (
                <button
                  type="button"
                  onClick={() => setShowUrnModal(true)}
                  className="rounded-md border border-surface-border px-4 py-2 text-sm font-medium text-ink transition-colors hover:border-accent hover:text-accent"
                >
                  {user?.urn ? "Edit URN" : "Add URN"}
                </button>
              )}
            </div>
          </section>

          {isStudent && (
            <section className="rounded-md border border-surface-border bg-white p-6">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Projects</h2>

              {projectsError && (
                <p className="mt-3 text-sm text-danger">Unable to load projects. Please try again.</p>
              )}
              {!projectsError && !projects && <p className="mt-3 text-sm text-ink-muted">Loading projects...</p>}

              {projects && (
                <ul className="mt-2 divide-y divide-surface-border">
                  {projects.map((project) => (
                    <li key={project.id}>
                      <Link
                        to={`/projects/${project.id}`}
                        className="flex items-center justify-between py-3 text-sm transition-colors hover:text-accent"
                      >
                        <span className="text-ink">{project.type}</span>
                        <span className="text-ink-muted">
                          {project.commitCount} commit{project.commitCount === 1 ? "" : "s"}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          {isStudent && (
            <section className="rounded-md border border-surface-border bg-white p-6">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Marks</h2>

              {marksError && <p className="mt-3 text-sm text-danger">Unable to load marks. Please try again.</p>}
              {!marksError && (!marks || !viva) && (
                <p className="mt-3 text-sm text-ink-muted">Loading marks...</p>
              )}

              {marks && viva && (
                <div className="mt-3 flex items-center justify-between">
                  <span className="text-sm font-medium text-ink">Total</span>
                  <span className="text-sm font-semibold text-ink">
                    {formatMark(grandTotal)}
                    {grandTotal !== null ? ` / ${GRAND_TOTAL_MAX}` : ""}
                  </span>
                </div>
              )}

              <Link to="/marks" className="mt-4 inline-block text-sm font-medium text-accent hover:underline">
                View Full Marks Portal →
              </Link>
            </section>
          )}
        </div>
      </main>

      {showEmailModal && <EmailEditModal onClose={() => setShowEmailModal(false)} />}
      {showUrnModal && <UrnEditModal onClose={() => setShowUrnModal(false)} />}
    </div>
  );
}

export default ProfilePage;
