import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { listStudents, removeStudent, resetStudentPassword } from "../api/students";
import AppHeader from "../components/AppHeader";
import TypedConfirmModal from "../components/TypedConfirmModal";
import PasswordResetFlow from "../components/PasswordResetFlow";
import CampusBadge from "../components/CampusBadge";
import { ROLES } from "../constants/roles";

function StudentListPage() {
  const { user } = useAuth();
  const [students, setStudents] = useState(null);
  const [error, setError] = useState(null);
  const [removingStudent, setRemovingStudent] = useState(null);
  const [resettingStudent, setResettingStudent] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [campusFilter, setCampusFilter] = useState("all");

  useEffect(() => {
    listStudents()
      .then((data) => setStudents(data.students))
      .catch((err) => setError(err.message));
  }, []);

  async function handleRemoveStudent() {
    await removeStudent(removingStudent.id);
    setStudents((prev) => prev.filter((student) => student.id !== removingStudent.id));
    setRemovingStudent(null);
  }

  const campusOptions = students
    ? [...new Set(students.map((student) => student.campus).filter(Boolean))].sort()
    : [];

  const filteredStudents = students
    ? students.filter((student) => {
        const query = searchQuery.trim().toLowerCase();
        const matchesQuery =
          !query ||
          student.name.toLowerCase().includes(query) ||
          student.email.toLowerCase().includes(query);
        const matchesCampus = campusFilter === "all" || student.campus === campusFilter;
        return matchesQuery && matchesCampus;
      })
    : null;

  return (
    <div className="min-h-screen bg-surface-subtle">
      <AppHeader
        actions={
          (user?.role === ROLES.ADMIN || user?.role === ROLES.TEACHER) && (
            <>
              {user?.role === ROLES.ADMIN && (
                <Link
                  to="/admin/users"
                  className="rounded border border-surface-border px-3 py-1.5 text-xs font-medium text-ink-muted transition-colors hover:bg-surface-light hover:text-ink"
                >
                  All Users
                </Link>
              )}
              <Link
                to="/admin/analytics"
                className="rounded border border-surface-border px-3 py-1.5 text-xs font-medium text-ink-muted transition-colors hover:bg-surface-light hover:text-ink"
              >
                Analytics
              </Link>
              <Link
                to="/admin/settings"
                className="rounded border border-surface-border px-3 py-1.5 text-xs font-medium text-ink-muted transition-colors hover:bg-surface-light hover:text-ink"
              >
                Config
              </Link>
              {user?.role === ROLES.ADMIN && (
                <Link
                  to="/admin/campuses"
                  className="rounded border border-surface-border px-3 py-1.5 text-xs font-medium text-ink-muted transition-colors hover:bg-surface-light hover:text-ink"
                >
                  Campuses
                </Link>
              )}
            </>
          )
        }
      />

      <main className="mx-auto max-w-6xl px-6 py-8">
        <h2 className="text-lg font-semibold text-ink">Students</h2>
        <p className="mt-1 text-sm text-ink-muted">Select a student to review their projects.</p>

        {error && <p className="mt-6 text-sm text-danger">Unable to load students. Please try again.</p>}
        {!error && !students && <p className="mt-6 text-sm text-ink-muted">Loading students...</p>}
        {students && students.length === 0 && <p className="mt-6 text-sm text-ink-muted">No students yet.</p>}

        {students && students.length > 0 && (
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <div className="min-w-[240px] flex-1">
              <label htmlFor="student-search" className="sr-only">
                Search students
              </label>
              <input
                id="student-search"
                type="text"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Search by name or email"
                className="w-full rounded-md border border-surface-border px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
              />
            </div>
            <div>
              <label htmlFor="campus-filter" className="sr-only">
                Filter by campus
              </label>
              <select
                id="campus-filter"
                value={campusFilter}
                onChange={(event) => setCampusFilter(event.target.value)}
                className="rounded-md border border-surface-border px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
              >
                <option value="all">All Campuses</option>
                {campusOptions.map((campus) => (
                  <option key={campus} value={campus}>
                    {campus}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        {filteredStudents && filteredStudents.length === 0 && students.length > 0 && (
          <p className="mt-6 text-sm text-ink-muted">No students match your search or filter.</p>
        )}

        {filteredStudents && filteredStudents.length > 0 && (
          <div className="mt-6 max-h-[32rem] overflow-y-auto rounded-md border border-surface-border bg-white">
            <table className="w-full table-fixed text-left text-sm">
              <thead className="sticky top-0 border-b border-surface-border bg-surface-subtle text-xs uppercase tracking-wide text-ink-muted">
                <tr>
                  <th className="w-[24%] px-4 py-3 font-medium">Name</th>
                  <th className="w-[30%] px-4 py-3 font-medium">Email</th>
                  <th className="w-[14%] px-4 py-3 font-medium">URN</th>
                  <th className="w-[32%] px-4 py-3" />
                </tr>
              </thead>
              <tbody>
                {filteredStudents.map((student) => (
                  <tr key={student.id} className="border-b border-surface-border last:border-0">
                    <td className="break-words px-4 py-3 text-ink">
                      <div className="flex items-center gap-2">
                        {student.name}
                        <CampusBadge campus={student.campus} />
                      </div>
                    </td>
                    <td className="break-all px-4 py-3 text-ink-muted">{student.email}</td>
                    <td className="break-all px-4 py-3 text-ink-muted">{student.urn || "—"}</td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex flex-wrap items-center justify-end gap-x-4 gap-y-1">
                        {user?.role === ROLES.ADMIN && (
                          <>
                            <button
                              onClick={() => setResettingStudent(student)}
                              className="text-xs font-medium text-accent hover:underline"
                            >
                              Reset Password
                            </button>
                            <button
                              onClick={() => setRemovingStudent(student)}
                              className="text-xs font-medium text-danger hover:underline"
                            >
                              Remove
                            </button>
                          </>
                        )}
                        <Link
                          to={`/students/${student.id}/projects`}
                          className="font-medium text-accent hover:underline"
                        >
                          View Projects →
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </main>

      {removingStudent && (
        <TypedConfirmModal
          title="Remove Student"
          warning={`This permanently deletes ${removingStudent.name}'s account, all 4 projects, and every captured commit. This cannot be undone.`}
          expectedText={removingStudent.email}
          confirmLabel="Remove Student"
          onConfirm={handleRemoveStudent}
          onClose={() => setRemovingStudent(null)}
        />
      )}

      <PasswordResetFlow
        target={resettingStudent}
        onClose={() => setResettingStudent(null)}
        onReset={(student, newPassword) => resetStudentPassword(student.id, newPassword)}
      />
    </div>
  );
}

export default StudentListPage;
