import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { listUsers, resetUserPassword, removeUser } from "../api/users";
import AppHeader from "../components/AppHeader";
import RoleBadge from "../components/RoleBadge";
import CampusBadge from "../components/CampusBadge";
import PasswordResetFlow from "../components/PasswordResetFlow";
import TypedConfirmModal from "../components/TypedConfirmModal";
import StatCard from "../components/StatCard";
import { ROLES } from "../constants/roles";

function UserListPage() {
  const navigate = useNavigate();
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

  return (
    <div className="min-h-screen bg-surface-subtle">
      <AppHeader
        back={
          <button onClick={() => navigate(-1)} className="text-sm font-medium text-accent hover:underline">
            ← Back
          </button>
        }
      />

      <main className="mx-auto max-w-6xl px-6 py-8">
        <h1 className="text-lg font-semibold text-ink">All Users</h1>
        <p className="mt-1 text-sm text-ink-muted">
          Every account on the platform, across all roles — students, teachers, and admins.
        </p>

        {error && <p className="mt-6 text-sm text-danger">Unable to load users. Please try again.</p>}
        {!error && !users && <p className="mt-6 text-sm text-ink-muted">Loading users...</p>}
        {users && users.length === 0 && <p className="mt-6 text-sm text-ink-muted">No users yet.</p>}

        {users && users.length > 0 && (
          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <StatCard label="Total Users" value={users.length} />
            <StatCard label="Students" value={users.filter((u) => u.role === ROLES.STUDENT).length} />
            <StatCard label="Instructors" value={users.filter((u) => u.role === ROLES.TEACHER).length} />
            <StatCard label="Admins" value={users.filter((u) => u.role === ROLES.ADMIN).length} />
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
                <StatCard key={campus} label={campus} value={count} />
              ))}
          </div>
        )}

        {users && users.length > 0 && (
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <div className="min-w-[240px] flex-1">
              <label htmlFor="user-search" className="sr-only">
                Search users
              </label>
              <input
                id="user-search"
                type="text"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Search by name or email"
                className="w-full rounded-md border border-surface-border px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
              />
            </div>
            <div>
              <label htmlFor="role-filter" className="sr-only">
                Filter by role
              </label>
              <select
                id="role-filter"
                value={roleFilter}
                onChange={(event) => setRoleFilter(event.target.value)}
                className="rounded-md border border-surface-border px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
              >
                <option value="all">All Roles</option>
                <option value={ROLES.STUDENT}>Students</option>
                <option value={ROLES.TEACHER}>Instructors</option>
                <option value={ROLES.ADMIN}>Admins</option>
              </select>
            </div>
            <div>
              <label htmlFor="user-campus-filter" className="sr-only">
                Filter by campus
              </label>
              <select
                id="user-campus-filter"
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

        {filteredUsers && filteredUsers.length === 0 && users.length > 0 && (
          <p className="mt-6 text-sm text-ink-muted">No users match your search or filters.</p>
        )}

        {filteredUsers && filteredUsers.length > 0 && (
          <div className="mt-6 max-h-[32rem] overflow-y-auto rounded-md border border-surface-border bg-white">
            <table className="w-full table-fixed text-left text-sm">
              <thead className="sticky top-0 border-b border-surface-border bg-surface-subtle text-xs uppercase tracking-wide text-ink-muted">
                <tr>
                  <th className="w-[22%] px-4 py-3 font-medium">Name</th>
                  <th className="w-[28%] px-4 py-3 font-medium">Email</th>
                  <th className="w-[12%] px-4 py-3 font-medium">Role</th>
                  <th className="w-[13%] px-4 py-3 font-medium">URN</th>
                  <th className="w-[25%] px-4 py-3" />
                </tr>
              </thead>
              <tbody>
                {filteredUsers.map((u) => (
                  <tr key={u.id} className="border-b border-surface-border last:border-0">
                    <td className="break-words px-4 py-3 text-ink">
                      <div className="flex items-center gap-2">
                        {u.name}
                        <CampusBadge campus={u.campus} />
                      </div>
                    </td>
                    <td className="break-all px-4 py-3 text-ink-muted">{u.email}</td>
                    <td className="px-4 py-3">
                      <RoleBadge role={u.role} />
                    </td>
                    <td className="break-all px-4 py-3 text-ink-muted">{u.urn || "—"}</td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex flex-wrap items-center justify-end gap-x-4 gap-y-1">
                        {(u.role === ROLES.ADMIN || u.role === ROLES.TEACHER) && u.id !== user?.id && (
                          <button
                            onClick={() => setResettingUser(u)}
                            className="text-xs font-medium text-accent hover:underline"
                          >
                            Reset Password
                          </button>
                        )}
                        {u.role === ROLES.TEACHER && u.id !== user?.id && (
                          <button
                            onClick={() => setRemovingUser(u)}
                            className="text-xs font-medium text-danger hover:underline"
                          >
                            Remove
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </main>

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
    </div>
  );
}

export default UserListPage;
