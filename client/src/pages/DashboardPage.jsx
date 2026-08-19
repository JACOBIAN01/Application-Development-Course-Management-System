import { useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { listProjects } from "../api/projects";
import ProjectCard from "../components/ProjectCard";
import ProblemStatementModal from "../components/ProblemStatementModal";
import RepositoryModal from "../components/RepositoryModal";
import VivaMarksCard from "../components/VivaMarksCard";

function DashboardPage() {
  const { user, logout } = useAuth();
  const [projects, setProjects] = useState(null);
  const [error, setError] = useState(null);
  const [selectingProject, setSelectingProject] = useState(null);
  const [submittingRepoProject, setSubmittingRepoProject] = useState(null);

  useEffect(() => {
    listProjects()
      .then((data) => setProjects(data.projects))
      .catch((err) => setError(err.message));
  }, []);

  function updateProject(updatedProject) {
    setProjects((prev) => prev.map((p) => (p.id === updatedProject.id ? updatedProject : p)));
  }

  function handleSelected(updatedProject) {
    updateProject(updatedProject);
    setSelectingProject(null);
  }

  function handleRepositorySubmitted(updatedProject) {
    updateProject(updatedProject);
    setSubmittingRepoProject(null);
  }

  return (
    <div className="min-h-screen bg-surface-subtle">
      <header className="border-b border-surface-border bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
          <div>
            <h1 className="text-base font-semibold text-primary">AD Portal</h1>
            <p className="text-xs text-ink-muted">
              {user?.name} · {user?.email}
            </p>
          </div>
          <button
            onClick={logout}
            className="rounded-md border border-surface-border px-3 py-1.5 text-sm font-medium text-ink-muted transition-colors hover:border-accent hover:text-accent"
          >
            Log Out
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-6 py-8">
        <h2 className="text-lg font-semibold text-ink">Your Projects</h2>
        <p className="mt-1 text-sm text-ink-muted">
          Track your problem statement, repository, and progress across all four projects.
        </p>

        {error && <p className="mt-6 text-sm text-danger">Unable to load your projects. Please try again.</p>}

        {!error && !projects && <p className="mt-6 text-sm text-ink-muted">Loading projects...</p>}

        {projects && (
          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {projects.map((project) => (
              <ProjectCard
                key={project.id}
                project={project}
                onSelectProblemStatement={setSelectingProject}
                onSubmitRepository={setSubmittingRepoProject}
              />
            ))}
          </div>
        )}

        <div className="mt-8 max-w-sm">
          <VivaMarksCard />
        </div>
      </main>

      {selectingProject && (
        <ProblemStatementModal
          project={selectingProject}
          onClose={() => setSelectingProject(null)}
          onSelected={handleSelected}
        />
      )}

      {submittingRepoProject && (
        <RepositoryModal
          project={submittingRepoProject}
          onClose={() => setSubmittingRepoProject(null)}
          onSubmitted={handleRepositorySubmitted}
        />
      )}
    </div>
  );
}

export default DashboardPage;
