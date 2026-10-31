import { useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { listUsers, resetUserPassword, removeUser } from "../api/users";
import { m } from "framer-motion";
import AdminShell from "../components/AdminShell";
import VivaAvatar from "../components/VivaAvatar";
import { AdminStat, EmptyPanel, Skeleton, ui } from "../components/adminUi";
import { Segmented, listItem, listStagger } from "../components/VivaMotion";
import { IconSearch, IconShield } from "../components/VivaIcons";
import RoleBadge from "../components/RoleBadge";
import CampusBadge from "../components/CampusBadge";
import PasswordResetFlow from "../components/PasswordResetFlow";
import TypedConfirmModal from "../components/TypedConfirmModal";
import { ROLES } from "../constants/roles";

function UserListPage() {
  const { user } = useAuth();
  const [users, setUsers] = useState(null);
  const [error, setError] = useState(null);
  const [resettingUser, setResettingUser] = useState(null);
  const [removingUser, setRemovingUser] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [campusFilter, setCampusFilter] = useState("all");

  useEffect(() => {
    listUsers()
      .then((data) => setUsers(data.users))
      .catch((err) => setError(err.message));
  }, []);

  async function handleRemoveUser() {
    await removeUser(removingUser.id);
    setUsers((prev) => prev.filter((u) => u.id !== removingUser.id));
    setRemovingUser(null);
  }

  const campusOptions = users
    ? [...new Set(users.map((u) => u.campus).filter(Boolean))].sort()
    : [];

  const filteredUsers = users
    ? users.filter((u) => {
        const query = searchQuery.trim().toLowerCase();
        const matchesQuery =
          !query || u.name.toLowerCase().includes(query) || u.email.toLowerCase().includes(query);
        const matchesRole = roleFilter === "all" || u.role === roleFilter;
        const matchesCampus = campusFilter === "all" || u.campus === campusFilter;
        return matchesQuery && matchesRole && matchesCampus;
      })
    : null;

  const roleOptions = [
    { value: "all", label: "All" },
    { value: ROLES.STUDENT, label: "Students" },
    { value: ROLES.TEACHER, label: "Instructors" },
    { value: ROLES.ADMIN, label: "Admins" },
  ];

  return (
    <AdminShell title="All Users" subtitle="Every account on the platform, across all roles: students, instructors and admins." width="lg">
      {error && <p className={ui.error}>Unable to load users. Please try again.</p>}
      {!error && !users && (
        <div className="flex flex-col gap-4">
          <Skeleton className="h-24" label="Loading users" />
          <Skeleton className="h-80" />
        </div>
      )}
      {users && users.length === 0 && <EmptyPanel icon={<IconShield className="h-5 w-5" />} title="No users yet" />}

      {users && users.length > 0 && (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <AdminStat label="Total users" value={users.length} />
            <AdminStat label="Students" value={users.filter((u) => u.role === ROLES.STUDENT).length} />
            <AdminStat label="Instructors" value={users.filter((u) => u.role === ROLES.TEACHER).length} />
            <AdminStat label="Admins" value={users.filter((u) => u.role === ROLES.ADMIN).length} />
            {Object.entries(
              users.reduce((counts, u) => {
                if (u.campus) {
                  counts[u.campus] = (counts[u.campus] || 0) + 1;
                }
                return counts;
              }, {})
            )
              .sort(([a], [b]) => a.localeCompare(b))
              .map(([campus, count]) => (
                <AdminStat key={campus} label={campus} value={count} tone="muted" />
              ))}
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <div className="relative min-w-[240px] flex-1">
              <label htmlFor="user-search" className="sr-only">
                Search users
              </label>
              <IconSearch className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
              <input
                id="user-search"
                type="search"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Search by name or email"
                className={`${ui.input} py-2.5 pl-10 shadow-sm`}
              />
            </div>
            <Segmented options={roleOptions} value={roleFilter} onChange={setRoleFilter} ariaLabel="Filter by role" size="sm" />
            <label htmlFor="user-campus-filter" className="sr-only">
              Filter by campus
            </label>
            <select id="user-campus-filter" value={campusFilter} onChange={(event) => setCampusFilter(event.target.value)} className={`${ui.select} shadow-sm`}>
              <option value="all">All campuses</option>
              {campusOptions.map((campus) => (
                <option key={campus} value={campus}>
                  {campus}
                </option>
              ))}
            </select>
          </div>

          <div className="mt-4">
            {filteredUsers.length === 0 ? (
              <EmptyPanel icon={<IconSearch className="h-5 w-5" />} title="No users match your search or filters" />
            ) : (
              <div className={ui.tableWrap}>
                <div className="max-h-[36rem] overflow-y-auto">
                  <table className="w-full min-w-[760px] table-fixed text-left text-sm">
                    <thead className={ui.thead}>
                      <tr>
                        <th className={`${ui.th} w-[28%]`}>Name</th>
                        <th className={`${ui.th} w-[28%]`}>Email</th>
                        <th className={`${ui.th} w-[12%]`}>Role</th>
                        <th className={`${ui.th} w-[12%]`}>URN</th>
                        <th className={`${ui.th} w-[20%]`}>
                          <span className="sr-only">Actions</span>
                        </th>
                      </tr>
                    </thead>
                    <m.tbody key={`${roleFilter}-${campusFilter}`} variants={listStagger} initial="initial" animate="animate">
                      {filteredUsers.map((u, index) => (
                        <m.tr key={u.id} custom={index} variants={listItem} className={ui.tr}>
                          <td className={ui.td}>
                            <div className="flex min-w-0 items-center gap-3">
                              <VivaAvatar name={u.name} size="sm" />
                              <span className="truncate font-medium text-ink">{u.name}</span>
                              <CampusBadge campus={u.campus} />
                            </div>
                          </td>
                          <td className={`${ui.td} truncate text-ink-muted`}>{u.email}</td>
                          <td className={ui.td}>
                            <RoleBadge role={u.role} />
                          </td>
                          <td className={`${ui.td} tabular-nums text-ink-muted`}>{u.urn || "—"}</td>
                          <td className={`${ui.td} text-right`}>
                            <div className="flex flex-wrap items-center justify-end gap-1">
                              {(u.role === ROLES.ADMIN || u.role === ROLES.TEACHER) && u.id !== user?.id && (
                                <button onClick={() => setResettingUser(u)} className={ui.mutedAction}>
                                  Reset password
                                </button>
                              )}
                              {u.role === ROLES.TEACHER && u.id !== user?.id && (
                                <button onClick={() => setRemovingUser(u)} className={ui.dangerAction}>
                                  Remove
                                </button>
                              )}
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

      <PasswordResetFlow
        target={resettingUser}
        onClose={() => setResettingUser(null)}
        onReset={(target, newPassword) => resetUserPassword(target.id, newPassword)}
      />

      {removingUser && (
        <TypedConfirmModal
          title="Remove Instructor"
          warning={`This permanently deletes ${removingUser.name}'s instructor account. This cannot be undone.`}
          expectedText={removingUser.email}
          confirmLabel="Remove Instructor"
          onConfirm={handleRemoveUser}
          onClose={() => setRemovingUser(null)}
        />
      )}
    </AdminShell>
  );
}

export default UserListPage;
