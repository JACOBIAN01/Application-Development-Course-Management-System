import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { listStudents, removeStudent, resetStudentPassword } from "../api/students";
import AppHeader from "../components/AppHeader";
import Modal from "../components/Modal";
import TypedConfirmModal from "../components/TypedConfirmModal";
import CampusBadge from "../components/CampusBadge";

const MIN_PASSWORD_LENGTH = 8;

function StudentListPage() {
  const { user } = useAuth();
  const [students, setStudents] = useState(null);
  const [error, setError] = useState(null);
  const [removingStudent, setRemovingStudent] = useState(null);
  const [resettingStudent, setResettingStudent] = useState(null);
  const [passwordMode, setPasswordMode] = useState("random");
  const [customPassword, setCustomPassword] = useState("");
  const [generatedPassword, setGeneratedPassword] = useState(null);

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

  async function handleResetPassword() {
    const { password } = await resetStudentPassword(
      resettingStudent.id,
      passwordMode === "custom" ? customPassword : undefined
    );
    setGeneratedPassword({ student: resettingStudent, password, wasCustom: passwordMode === "custom" });
    setResettingStudent(null);
  }

  return (
    <div className="min-h-screen bg-surface-subtle">
      <AppHeader
        actions={
          (user?.role === "admin" || user?.role === "teacher") && (
            <>
              {user?.role === "admin" && (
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
                Sync Settings
              </Link>
              {user?.role === "admin" && (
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
                    <td className="px-4 py-3 text-ink">
                      <div className="flex items-center gap-2">
                        {student.name}
                        <CampusBadge campus={student.campus} />
                      </div>
                    </td>
                    <td className="px-4 py-3 text-ink-muted">{student.email}</td>
                    <td className="px-4 py-3 text-ink-muted">{student.urn || "—"}</td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-4">
                        {user?.role === "admin" && (
                          <>
                            <button
                              onClick={() => {
                                setPasswordMode("random");
                                setCustomPassword("");
                                setResettingStudent(student);
                              }}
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

      {resettingStudent && (
        <TypedConfirmModal
          title="Reset Password"
          warning={`This immediately invalidates ${resettingStudent.name}'s current password. They will need the new password to log in again.`}
          expectedText={resettingStudent.email}
          confirmLabel="Reset Password"
          onConfirm={handleResetPassword}
          onClose={() => setResettingStudent(null)}
          disableConfirm={passwordMode === "custom" && customPassword.length < MIN_PASSWORD_LENGTH}
        >
          <div className="mt-4 space-y-2">
            <label className="flex items-center gap-2 text-sm text-ink">
              <input
                type="radio"
                name="password-mode"
                checked={passwordMode === "random"}
                onChange={() => setPasswordMode("random")}
              />
              Generate a random password
            </label>
            <label className="flex items-center gap-2 text-sm text-ink">
              <input
                type="radio"
                name="password-mode"
                checked={passwordMode === "custom"}
                onChange={() => setPasswordMode("custom")}
              />
              Set a specific password
            </label>

            {passwordMode === "custom" && (
              <div className="pl-6">
                <input
                  type="text"
                  value={customPassword}
                  onChange={(event) => setCustomPassword(event.target.value)}
                  placeholder="New password"
                  autoComplete="off"
                  className="w-full rounded-md border border-surface-border px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
                />
                <p className="mt-1 text-xs text-ink-muted">At least {MIN_PASSWORD_LENGTH} characters.</p>
              </div>
            )}
          </div>
        </TypedConfirmModal>
      )}

      {generatedPassword && (
        <Modal onClose={() => setGeneratedPassword(null)} ariaLabel="Password Reset">
          <h2 className="text-base font-semibold text-ink">Password Reset</h2>
          <p className="mt-2 text-sm text-ink-muted">
            {generatedPassword.wasCustom
              ? `${generatedPassword.student.name}'s password has been updated to the value below.`
              : `Share this with ${generatedPassword.student.name} directly (chat, in person, etc.). It will not be shown again.`}
          </p>
          <div className="mt-4 flex items-center gap-2">
            <code className="flex-1 rounded-md border border-surface-border bg-surface-subtle px-3 py-2 text-sm text-ink">
              {generatedPassword.password}
            </code>
            <button
              type="button"
              onClick={() => navigator.clipboard.writeText(generatedPassword.password)}
              className="shrink-0 rounded-md border border-surface-border px-3 py-2 text-xs font-medium text-ink-muted transition-colors hover:bg-surface-light"
            >
              Copy
            </button>
          </div>
          <button
            type="button"
            onClick={() => setGeneratedPassword(null)}
            className="mt-4 w-full rounded-md bg-primary px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-primary/90"
          >
            Done
          </button>
        </Modal>
      )}
    </div>
  );
}

export default StudentListPage;
