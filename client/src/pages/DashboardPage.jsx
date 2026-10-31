import { Suspense, lazy, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { listProjects, submitBuildLink, submitSubmissionLink } from "../api/projects";
import { getDeadlines, getMajorProjectConfig } from "../api/settings";
import { updateMyGithubUsername } from "../api/teams";
import { useAuth } from "../context/AuthContext";
import AppHeader from "../components/AppHeader";
import ProjectCard from "../components/ProjectCard";
import ProjectNavSidebar from "../components/ProjectNavSidebar";
import ProjectsOverview from "../components/ProjectsOverview";
import ProblemStatementModal from "../components/ProblemStatementModal";
import RepositoryModal from "../components/RepositoryModal";
import TeamRepositoryModal from "../components/TeamRepositoryModal";
import AiChatHistoryLinkModal from "../components/AiChatHistoryLinkModal";
import ExecutableUploadModal from "../components/ExecutableUploadModal";
import LinkSubmissionModal from "../components/LinkSubmissionModal";
import LoadingState from "../components/LoadingState";
import EmptyState from "../components/EmptyState";
import { useViva } from "../context/VivaContext";

// Loaded on demand so its animation library stays out of the main bundle.
const VivaPanel = lazy(() => import("../components/VivaPanel"));

function DashboardPage() {
  const { user } = useAuth();
  const { status: vivaStatus } = useViva();
  const problemStatementLocked = Boolean(user && (!user.campus || !user.urn));
  const [searchParams, setSearchParams] = useSearchParams();
  const [projects, setProjects] = useState(null);
  const [deadlines, setDeadlines] = useState({});
  const [error, setError] = useState(null);
  const [selectingProject, setSelectingProject] = useState(null);
  const [submittingRepoProject, setSubmittingRepoProject] = useState(null);
  const [submittingAiChatLinkProject, setSubmittingAiChatLinkProject] = useState(null);
  const [submittingExecutableProject, setSubmittingExecutableProject] = useState(null);
  const [submittingBuildLinkProject, setSubmittingBuildLinkProject] = useState(null);
  const [submittingSubmissionLinkProject, setSubmittingSubmissionLinkProject] = useState(null);
  const [majorProjectMode, setMajorProjectMode] = useState(null);
  const [submittingTeamRepoProject, setSubmittingTeamRepoProject] = useState(null);

  function refreshProjects() {
    return listProjects()
      .then((data) => setProjects(data.projects))
      .catch((err) => setError(err.message));
  }

  useEffect(() => {
    refreshProjects();
    getDeadlines()
      .then((data) => setDeadlines(data.deadlines))
      .catch(() => {
        // Deadlines are informational - a failure here shouldn't block the
        // rest of the dashboard from loading.
      });
    getMajorProjectConfig()
      .then((data) => setMajorProjectMode(data.config.mode))
      .catch(() => {
        // Falling back to null (no team UI shown) is safe - Individual
        // mode is the default everywhere.
      });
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

  function handleExecutableSubmitted(updatedProject) {
    updateProject(updatedProject);
    setSubmittingExecutableProject(null);
  }

  function handleBuildLinkSubmitted(updatedProject) {
    updateProject(updatedProject);
    setSubmittingBuildLinkProject(null);
  }

  function handleSubmissionLinkSubmitted(updatedProject) {
    updateProject(updatedProject);
    setSubmittingSubmissionLinkProject(null);
  }

  function handleTeamRepositorySubmitted() {
    setSubmittingTeamRepoProject(null);
    refreshProjects();
  }

  async function handleUpdateGithubUsername(project, username) {
    await updateMyGithubUsername(project.team.id, username);
    await refreshProjects();
  }

  const selectedProjectId = searchParams.get("project");
  const selectedProject = projects?.find((p) => p.id === selectedProjectId) ?? null;
  const showVivaTab = Boolean(vivaStatus?.eligible || vivaStatus?.booking);
  const vivaSelected = showVivaTab && searchParams.get("view") === "viva";

  function handleSelectProject(projectId) {
    setSearchParams(projectId ? { project: projectId } : {});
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

      <main className="mx-auto max-w-[1440px] px-6 py-6">
        <h2 className="text-xl font-semibold tracking-tight text-ink">Your Projects</h2>
        <p className="mt-1 text-sm text-ink-muted">
          Manage your project submissions, repositories, progress, and evaluation status.
        </p>

        {error && (
          <div className="mt-6">
            <EmptyState message="Unable to load your projects. Please try again." tone="danger" />
          </div>
        )}

        {!error && !projects && (
          <div className="mt-6">
            <LoadingState message="Loading projects..." />
          </div>
        )}

        {projects && (
          <div className="mt-5 flex flex-col gap-5 lg:flex-row lg:items-start">
            <ProjectNavSidebar
              projects={projects}
              deadlines={deadlines}
              selectedProjectId={vivaSelected ? null : selectedProject?.id ?? null}
              onSelect={handleSelectProject}
              viva={
                showVivaTab
                  ? { isActive: vivaSelected, booked: Boolean(vivaStatus.booking), onSelect: () => setSearchParams({ view: "viva" }) }
                  : undefined
              }
            />

            <div className="min-w-0 flex-1">
              {vivaSelected ? (
                <Suspense fallback={<LoadingState message="Loading your viva..." />}>
                  <VivaPanel />
                </Suspense>
              ) : selectedProject ? (
                <div key={selectedProject.id} className="animate-panel-in">
                  <ProjectCard
                    project={selectedProject}
                    onSelectProblemStatement={setSelectingProject}
                    problemStatementLocked={problemStatementLocked}
                    onSubmitRepository={setSubmittingRepoProject}
                    onSubmitAiChatHistoryLink={setSubmittingAiChatLinkProject}
                    onSubmitExecutable={setSubmittingExecutableProject}
                    onSubmitBuildLink={setSubmittingBuildLinkProject}
                    onSubmitSubmissionLink={setSubmittingSubmissionLinkProject}
                    deadline={deadlines[selectedProject.type]}
                    majorProjectMode={majorProjectMode}
                    currentUserId={user?.id}
                    onUpdateGithubUsername={handleUpdateGithubUsername}
                    onSubmitTeamRepository={setSubmittingTeamRepoProject}
                  />
                </div>
              ) : (
                <ProjectsOverview
                  projects={projects}
                  deadlines={deadlines}
                  onSelectProject={handleSelectProject}
                  userName={user?.name}
                />
              )}
            </div>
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

      {submittingTeamRepoProject && (
        <TeamRepositoryModal
          team={submittingTeamRepoProject.team}
          repository={submittingTeamRepoProject.repository}
          onClose={() => setSubmittingTeamRepoProject(null)}
          onSubmitted={handleTeamRepositorySubmitted}
        />
      )}

      {submittingAiChatLinkProject && (
        <AiChatHistoryLinkModal
          project={submittingAiChatLinkProject}
          onClose={() => setSubmittingAiChatLinkProject(null)}
          onSubmitted={handleAiChatLinkSubmitted}
        />
      )}

      {submittingExecutableProject && (
        <ExecutableUploadModal
          project={submittingExecutableProject}
          onClose={() => setSubmittingExecutableProject(null)}
          onSubmitted={handleExecutableSubmitted}
        />
      )}

      {submittingBuildLinkProject && (
        <LinkSubmissionModal
          project={submittingBuildLinkProject}
          label="Build Link"
          currentUrl={submittingBuildLinkProject.buildLink?.url}
          submit={submitBuildLink}
          helpText={`Upload your ${
            submittingBuildLinkProject.type === "Mobile Application" ? ".apk" : ".dmg"
          } file to Google Drive (or similar), set sharing to "Anyone with the link", and paste the link here.`}
          onClose={() => setSubmittingBuildLinkProject(null)}
          onSubmitted={handleBuildLinkSubmitted}
        />
      )}

      {submittingSubmissionLinkProject && (
        <LinkSubmissionModal
          project={submittingSubmissionLinkProject}
          label="Submission Link"
          currentUrl={submittingSubmissionLinkProject.submissionLink?.url}
          submit={submitSubmissionLink}
          helpText={`Upload your files to Google Drive (or similar), set sharing to "Anyone with the link", and paste the link here.${
            submittingSubmissionLinkProject.team ? " This link is shared with your team." : ""
          }`}
          onClose={() => setSubmittingSubmissionLinkProject(null)}
          onSubmitted={handleSubmissionLinkSubmitted}
        />
      )}
    </div>
  );
}

export default DashboardPage;
