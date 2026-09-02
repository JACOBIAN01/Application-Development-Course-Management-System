import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { listProjects } from "../api/projects";
import { useAuth } from "../context/AuthContext";
import AppHeader from "../components/AppHeader";
import ProjectCard from "../components/ProjectCard";
import ProblemStatementModal from "../components/ProblemStatementModal";
import RepositoryModal from "../components/RepositoryModal";
import AiChatHistoryLinkModal from "../components/AiChatHistoryLinkModal";

function DashboardPage() {
  const { user } = useAuth();
  const problemStatementLocked = Boolean(user && (!user.campus || !user.urn));
  const [projects, setProjects] = useState(null);
  const [error, setError] = useState(null);
  const [selectingProject, setSelectingProject] = useState(null);
  const [submittingRepoProject, setSubmittingRepoProject] = useState(null);
  const [submittingAiChatLinkProject, setSubmittingAiChatLinkProject] = useState(null);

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

  function handleAiChatLinkSubmitted(updatedProject) {
    updateProject(updatedProject);
    setSubmittingAiChatLinkProject(null);
  }

  return (
    <div className="min-h-screen bg-surface-subtle">
      <AppHeader
        actions={
          <>
            <Link
              to="/marks"
              className="rounded border border-surface-border px-3 py-1.5 text-xs font-medium text-ink-muted transition-colors hover:bg-surface-light hover:text-ink"
            >
              Marks Portal
            </Link>
            <Link
              to="/profile"
              className="rounded border border-surface-border px-3 py-1.5 text-xs font-medium text-ink-muted transition-colors hover:bg-surface-light hover:text-ink"
            >
              Profile
            </Link>
          </>
        }
      />

      <main className="mx-auto max-w-5xl px-6 py-6">
        <h2 className="text-xl font-semibold tracking-tight text-ink">Your Projects</h2>
        <p className="mt-1 text-sm text-ink-muted">
          Manage your project submissions, repositories, progress, and evaluation status.
        </p>

        {error && <p className="mt-6 text-sm text-danger">Unable to load your projects. Please try again.</p>}

        {!error && !projects && <p className="mt-6 text-sm text-ink-muted">Loading projects...</p>}

        {projects && (
          <div className="mt-5 flex flex-col gap-4">
            {projects.map((project) => (
              <ProjectCard
                key={project.id}
                project={project}
                onSelectProblemStatement={setSelectingProject}
                problemStatementLocked={problemStatementLocked}
                onSubmitRepository={setSubmittingRepoProject}
                onSubmitAiChatHistoryLink={setSubmittingAiChatLinkProject}
              />
            ))}
          </div>
        )}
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

      {submittingAiChatLinkProject && (
        <AiChatHistoryLinkModal
          project={submittingAiChatLinkProject}
          onClose={() => setSubmittingAiChatLinkProject(null)}
          onSubmitted={handleAiChatLinkSubmitted}
        />
      )}
    </div>
  );
}

export default DashboardPage;
