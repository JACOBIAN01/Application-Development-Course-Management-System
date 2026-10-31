import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { getStudentProjects, clearProjectRepository, resetProject } from "../api/students";
import { getDeadlines } from "../api/settings";
import { useAuth } from "../context/AuthContext";
import { m } from "framer-motion";
import AdminShell from "../components/AdminShell";
import VivaAvatar from "../components/VivaAvatar";
import { Skeleton, ui } from "../components/adminUi";
import { listItem, listStagger } from "../components/VivaMotion";
import { IconArrowLeft } from "../components/VivaIcons";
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
    <AdminShell
      width="lg"
      back={
        <Link to="/" className="mb-4 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-sm font-medium text-accent transition-colors hover:bg-accent/[0.07]">
          <IconArrowLeft className="h-4 w-4" />
          Students
        </Link>
      }
      title={data ? (
        <span className="flex flex-wrap items-center gap-3">
          <VivaAvatar name={data.student.name} size="lg" />
          {data.student.name}
          <CampusBadge campus={data.student.campus} />
        </span>
      ) : "Student"}
      subtitle={data ? `${data.student.email} · URN ${data.student.urn || "—"}` : undefined}
    >
      {error && <p className={ui.error}>Unable to load this student's projects. Please try again.</p>}
      {!error && !data && (
        <div className="flex flex-col gap-4">
          <Skeleton className="h-48" label="Loading student projects" />
          <Skeleton className="h-48" />
        </div>
      )}

      {data && (
        <m.div variants={listStagger} initial="initial" animate="animate" className="flex flex-col gap-5">
          {data.projects.map((project, index) => (
            <m.div key={project.id} custom={index} variants={listItem}>
              <ProjectCard
                project={project}
                deadline={deadlines[project.type]}
                adminActions={
                  user?.role === ROLES.ADMIN && (
                    <>
                      <button onClick={() => setPendingAction({ type: "clear", project })} className={ui.dangerAction}>
                        Clear Repository
                      </button>
                      <button onClick={() => setPendingAction({ type: "reset", project })} className={ui.dangerAction}>
                        Reset Project
                      </button>
                    </>
                  )
                }
              />
            </m.div>
          ))}
        </m.div>
      )}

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
    </AdminShell>
  );
}

export default StudentProjectsPage;
