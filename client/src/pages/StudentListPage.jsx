import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { listStudents } from "../api/students";

function StudentListPage() {
  const { user, logout } = useAuth();
  const [students, setStudents] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    listStudents()
      .then((data) => setStudents(data.students))
      .catch((err) => setError(err.message));
  }, []);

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
          <div className="flex items-center gap-3">
            {user?.role === "admin" && (
              <Link
                to="/admin/settings"
                className="rounded-md border border-surface-border px-3 py-1.5 text-sm font-medium text-ink-muted transition-colors hover:border-accent hover:text-accent"
              >
                Sync Settings
              </Link>
            )}
            <button
              onClick={logout}
              className="rounded-md border border-surface-border px-3 py-1.5 text-sm font-medium text-ink-muted transition-colors hover:border-accent hover:text-accent"
            >
              Log Out
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-6 py-8">
        <h2 className="text-lg font-semibold text-ink">Students</h2>
        <p className="mt-1 text-sm text-ink-muted">Select a student to review their projects.</p>

        {error && <p className="mt-6 text-sm text-danger">Unable to load students. Please try again.</p>}
        {!error && !students && <p className="mt-6 text-sm text-ink-muted">Loading students...</p>}
        {students && students.length === 0 && <p className="mt-6 text-sm text-ink-muted">No students yet.</p>}

        {students && students.length > 0 && (
          <div className="mt-6 overflow-x-auto rounded-md border border-surface-border bg-white">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-surface-border bg-surface-subtle text-xs uppercase tracking-wide text-ink-muted">
                <tr>
                  <th className="px-4 py-3 font-medium">Name</th>
                  <th className="px-4 py-3 font-medium">Email</th>
                  <th className="px-4 py-3 font-medium">URN</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody>
                {students.map((student) => (
                  <tr key={student.id} className="border-b border-surface-border last:border-0">
                    <td className="px-4 py-3 text-ink">{student.name}</td>
                    <td className="px-4 py-3 text-ink-muted">{student.email}</td>
                    <td className="px-4 py-3 text-ink-muted">{student.urn || "—"}</td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        to={`/students/${student.id}/projects`}
                        className="font-medium text-accent hover:underline"
                      >
                        View Projects →
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </main>
    </div>
  );
}

export default StudentListPage;
