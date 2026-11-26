import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { m } from "framer-motion";
import { useAuth } from "../context/AuthContext";
import { listStudents, removeStudent, resetStudentPassword } from "../api/students";
import AdminShell from "../components/AdminShell";
import TypedConfirmModal from "../components/TypedConfirmModal";
import PasswordResetFlow from "../components/PasswordResetFlow";
import CampusBadge from "../components/CampusBadge";
import VivaAvatar from "../components/VivaAvatar";
import { AdminStat, EmptyPanel, Skeleton, ui } from "../components/adminUi";
import { listItem, listStagger } from "../components/VivaMotion";
import { IconArrowRight, IconSearch, IconUsers } from "../components/VivaIcons";
import { ROLES } from "../constants/roles";

function StudentListPage() {
  const { user } = useAuth();
  const [students, setStudents] = useState(null);
  const [error, setError] = useState(null);
  const [removingStudent, setRemovingStudent] = useState(null);
  const [resettingStudent, setResettingStudent] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [campusFilter, setCampusFilter] = useState("all");
  const isAdmin = user?.role === ROLES.ADMIN;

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

  const campusOptions = students ? [...new Set(students.map((student) => student.campus).filter(Boolean))].sort() : [];

  const filteredStudents = useMemo(() => {
    if (!students) return null;
    const query = searchQuery.trim().toLowerCase();
    return students.filter((student) => {
      const matchesQuery =
        !query ||
        student.name.toLowerCase().includes(query) ||
        student.email.toLowerCase().includes(query);
      const matchesCampus = campusFilter === "all" || student.campus === campusFilter;
      return matchesQuery && matchesCampus;
    });
  }, [students, searchQuery, campusFilter]);

  const campusCounts = useMemo(() => {
    const counts = {};
    for (const student of students || []) {
      if (student.campus) counts[student.campus] = (counts[student.campus] || 0) + 1;
    }
    return Object.entries(counts).sort(([a], [b]) => a.localeCompare(b));
  }, [students]);

  return (
    <AdminShell title="Students" subtitle="Select a student to review their projects, repositories and commit history." width="lg">
      {error && <p className={ui.error}>Unable to load students. Please try again.</p>}
      {!error && !students && (
        <div className="flex flex-col gap-4">
          <Skeleton className="h-24" label="Loading students" />
          <Skeleton className="h-80" />
        </div>
      )}
      {students && students.length === 0 && <EmptyPanel icon={<IconUsers className="h-5 w-5" />} title="No students yet" hint="Students appear here after they sign in for the first time." />}

      {students && students.length > 0 && (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <AdminStat label="All students" value={students.length} />
            {campusCounts.slice(0, 3).map(([campus, count]) => (
              <AdminStat key={campus} label={campus} value={count} tone="muted" />
            ))}
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <div className="relative min-w-[240px] flex-1">
              <label htmlFor="student-search" className="sr-only">
                Search students
              </label>
              <IconSearch className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
              <input
                id="student-search"
                type="search"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Search by name or email"
                className={`${ui.input} py-2.5 pl-10 shadow-sm`}
              />
            </div>
            <label htmlFor="campus-filter" className="sr-only">
              Filter by campus
            </label>
            <select id="campus-filter" value={campusFilter} onChange={(event) => setCampusFilter(event.target.value)} className={`${ui.select} py-2.5 shadow-sm`}>
              <option value="all">All campuses</option>
              {campusOptions.map((campus) => (
                <option key={campus} value={campus}>
                  {campus}
                </option>
              ))}
            </select>
            <span className="text-xs tabular-nums text-ink-muted">{filteredStudents.length} shown</span>
          </div>

          <div className="mt-4">
            {filteredStudents.length === 0 ? (
              <EmptyPanel icon={<IconSearch className="h-5 w-5" />} title="No students match" hint="Try a different name, email or campus." />
            ) : (
              <div className={ui.tableWrap}>
                <div className="max-h-[36rem] overflow-y-auto">
                  <table className="w-full min-w-[720px] table-fixed text-left text-sm">
                    <thead className={ui.thead}>
                      <tr>
                        <th className={`${ui.th} w-[34%]`}>Student</th>
                        <th className={`${ui.th} w-[30%]`}>Email</th>
                        <th className={`${ui.th} w-[14%]`}>URN</th>
                        <th className={`${ui.th} w-[22%]`}>
                          <span className="sr-only">Actions</span>
                        </th>
                      </tr>
                    </thead>
                    <m.tbody key={`${campusFilter}`} variants={listStagger} initial="initial" animate="animate">
                      {filteredStudents.map((student, index) => (
                        <m.tr key={student.id} custom={index} variants={listItem} className={`group ${ui.tr}`}>
                          <td className={ui.td}>
                            <Link to={`/students/${student.id}/projects`} className="flex min-w-0 items-center gap-3">
                              <VivaAvatar name={student.name} size="sm" />
                              <span className="truncate font-medium text-ink group-hover:text-accent">{student.name}</span>
                              <CampusBadge campus={student.campus} />
                            </Link>
                          </td>
                          <td className={`${ui.td} truncate text-ink-muted`}>{student.email}</td>
                          <td className={`${ui.td} tabular-nums text-ink-muted`}>{student.urn || "—"}</td>
                          <td className={`${ui.td} text-right`}>
                            <div className="flex flex-wrap items-center justify-end gap-1">
                              {isAdmin && (
                                <>
                                  <button type="button" onClick={() => setResettingStudent(student)} className={ui.mutedAction}>
                                    Reset password
                                  </button>
                                  <button type="button" onClick={() => setRemovingStudent(student)} className={ui.dangerAction}>
                                    Remove
                                  </button>
                                </>
                              )}
                              <Link
                                to={`/students/${student.id}/projects`}
                                className="inline-flex items-center gap-1 rounded-md bg-accent/[0.07] px-2 py-1 text-xs font-medium text-accent transition-colors hover:bg-accent hover:text-white"
                              >
                                Projects
                                <IconArrowRight className="h-3.5 w-3.5" />
                              </Link>
                              <Link
                                to={`/students/${student.id}/marks`}
                                className="inline-flex items-center gap-1 rounded-md bg-accent/[0.07] px-2 py-1 text-xs font-medium text-accent transition-colors hover:bg-accent hover:text-white"
                              >
                                Marks
                                <IconArrowRight className="h-3.5 w-3.5" />
                              </Link>
                            </div>
                          </td>
                        </m.tr>
                      ))}
                    </m.tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </>
      )}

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
    </AdminShell>
  );
}

export default StudentListPage;
