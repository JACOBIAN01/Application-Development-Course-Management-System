import { useAuth } from "../context/AuthContext";

function AppHeader({ back, actions }) {
  const { user, logout } = useAuth();

  return (
    <header className="border-b border-surface-border bg-white">
      <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
        <div>
          {back || (
            <>
              <h1 className="text-base font-semibold text-primary">AD Portal</h1>
              <p className="text-xs text-ink-muted">
                {user?.name} · {user?.email}
              </p>
            </>
          )}
        </div>
        <div className="flex items-center gap-3">
          {actions}
          <button
            onClick={logout}
            className="rounded-md border border-surface-border px-3 py-1.5 text-sm font-medium text-ink-muted transition-colors hover:border-accent hover:text-accent"
          >
            Log Out
          </button>
        </div>
      </div>
    </header>
  );
}

export default AppHeader;
