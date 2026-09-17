import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { getStudentProjects, clearProjectRepository, resetProject } from "../api/students";
import { getDeadlines } from "../api/settings";
import { useAuth } from "../context/AuthContext";
import AppHeader from "../components/AppHeader";
import ProjectCard from "../components/ProjectCard";
import TypedConfirmModal from "../components/TypedConfirmModal";
import CampusBadge from "../components/CampusBadge";
import { ROLES } from "../constants/roles";

function StudentProjectsPage() {
  const { studentId } = useParams();
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [deadlines, setDeadlines] = useState({});
  const [error, setError] = useState(null);
  const [pendingAction, setPendingAction] = useState(null);

  useEffect(() => {
    getStudentProjects(studentId)
      .then(setData)
      .catch((err) => setError(err.message));
    getDeadlines({ studentId })
      .then((res) => setDeadlines(res.deadlines))
      .catch(() => {
        // Deadlines are informational - a failure here shouldn't block the
        // rest of the page from loading.
      });
  }, [studentId]);

  function updateProject(updatedProject) {
    setData((prev) => ({
      ...prev,
      projects: prev.projects.map((project) => (project.id === updatedProject.id ? updatedProject : project)),
    }));
  }

  async function handleConfirmAction() {
    const { type, project } = pendingAction;
    const result =
      type === "clear"
        ? await clearProjectRepository(studentId, project.id)
        : await resetProject(studentId, project.id);
    updateProject(result.project);
    setPendingAction(null);
  }

  return (
    <div className="min-h-screen bg-surface-subtle">
      <AppHeader
        back={
          <Link to="/" className="text-sm font-medium text-accent hover:underline">
            ← Back to Students
          </Link>
        }
      />

      <main className="mx-auto max-w-5xl px-6 py-8">
        {error && (
          <p className="text-sm text-danger">Unable to load this student's projects. Please try again.</p>
        )}
        {!error && !data && <p className="text-sm text-ink-muted">Loading student projects...</p>}

        {data && (
          <>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-semibold text-ink">{data.student.name}</h1>
              <CampusBadge campus={data.student.campus} />
            </div>
            <p className="mt-1 text-sm text-ink-muted">
              {data.student.email} · URN {data.student.urn || "—"}
            </p>

            <div className="mt-6 flex flex-col gap-4">
              {data.projects.map((project) => (
                <ProjectCard
                  key={project.id}
                  project={project}
                  deadline={deadlines[project.type]}
                  adminActions={
                    user?.role === ROLES.ADMIN && (
                      <>
                        <button
                          onClick={() => setPendingAction({ type: "clear", project })}
                          className="text-xs font-medium text-danger hover:underline"
                        >
                          Clear Repository
                        </button>
                        <button
                          onClick={() => setPendingAction({ type: "reset", project })}
                          className="text-xs font-medium text-danger hover:underline"
                        >
                          Reset Project
                        </button>
                      </>
                    )
                  }
                />
              ))}
            </div>
          </>
        )}
      </main>

      {pendingAction && (
        <TypedConfirmModal
          title={pendingAction.type === "clear" ? "Clear Repository" : "Reset Project"}
          warning={
            pendingAction.type === "clear"
              ? `This permanently deletes all captured commits for ${pendingAction.project.type} and clears its submitted repository. The student will be able to submit a repository again as if for the first time. This cannot be undone.`
              : `This permanently deletes all captured commits, clears the selected problem statement, and resets ${pendingAction.project.type} back to Not Started. This cannot be undone.`
          }
          expectedText={pendingAction.project.type}
          confirmLabel={pendingAction.type === "clear" ? "Clear Repository" : "Reset Project"}
          onConfirm={handleConfirmAction}
          onClose={() => setPendingAction(null)}
        />
      )}
    </div>
  );
}

export default StudentProjectsPage;
