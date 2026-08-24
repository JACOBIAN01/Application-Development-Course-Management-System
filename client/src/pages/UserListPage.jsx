import { useEffect, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { listUsers } from "../api/users";
import AppHeader from "../components/AppHeader";
import RoleBadge from "../components/RoleBadge";
import CampusBadge from "../components/CampusBadge";

function UserListPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [users, setUsers] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    listUsers()
      .then((data) => setUsers(data.users))
      .catch((err) => setError(err.message));
  }, []);

  if (user && user.role !== "admin") {
    return <Navigate to="/" replace />;
  }

  return (
    <div className="min-h-screen bg-surface-subtle">
      <AppHeader
        back={
          <button onClick={() => navigate(-1)} className="text-sm font-medium text-accent hover:underline">
            ← Back
          </button>
        }
      />

      <main className="mx-auto max-w-5xl px-6 py-8">
        <h1 className="text-lg font-semibold text-ink">All Users</h1>
        <p className="mt-1 text-sm text-ink-muted">
          Every account on the platform, across all roles — students, teachers, and admins.
        </p>

        {error && <p className="mt-6 text-sm text-danger">Unable to load users. Please try again.</p>}
        {!error && !users && <p className="mt-6 text-sm text-ink-muted">Loading users...</p>}
        {users && users.length === 0 && <p className="mt-6 text-sm text-ink-muted">No users yet.</p>}

        {users && users.length > 0 && (
          <div className="mt-6 overflow-x-auto rounded-md border border-surface-border bg-white">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-surface-border bg-surface-subtle text-xs uppercase tracking-wide text-ink-muted">
                <tr>
                  <th className="px-4 py-3 font-medium">Name</th>
                  <th className="px-4 py-3 font-medium">Email</th>
                  <th className="px-4 py-3 font-medium">Role</th>
                  <th className="px-4 py-3 font-medium">URN</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id} className="border-b border-surface-border last:border-0">
                    <td className="px-4 py-3 text-ink">
                      <div className="flex items-center gap-2">
                        {u.name}
                        <CampusBadge campus={u.campus} />
                      </div>
                    </td>
                    <td className="px-4 py-3 text-ink-muted">{u.email}</td>
                    <td className="px-4 py-3">
                      <RoleBadge role={u.role} />
                    </td>
                    <td className="px-4 py-3 text-ink-muted">{u.urn || "—"}</td>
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

export default UserListPage;
