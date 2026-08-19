import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { getStudentProjects } from "../api/students";
import ProjectCard from "../components/ProjectCard";

function StudentProjectsPage() {
  const { studentId } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    getStudentProjects(studentId)
      .then(setData)
      .catch((err) => setError(err.message));
  }, [studentId]);

  return (
    <div className="min-h-screen bg-surface-subtle">
      <header className="border-b border-surface-border bg-white">
        <div className="mx-auto max-w-5xl px-6 py-4">
          <Link to="/" className="text-sm font-medium text-accent hover:underline">
            ← Back to Students
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-6 py-8">
        {error && (
          <p className="text-sm text-danger">Unable to load this student's projects. Please try again.</p>
        )}
        {!error && !data && <p className="text-sm text-ink-muted">Loading...</p>}

        {data && (
          <>
            <h1 className="text-xl font-semibold text-ink">{data.student.name}</h1>
            <p className="mt-1 text-sm text-ink-muted">
              {data.student.email} · URN {data.student.urn || "—"}
            </p>

            <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {data.projects.map((project) => (
                <ProjectCard key={project.id} project={project} />
              ))}
            </div>
          </>
        )}
      </main>
    </div>
  );
}

export default StudentProjectsPage;
