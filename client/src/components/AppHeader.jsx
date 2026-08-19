import { useAuth } from "../context/AuthContext";

function AppHeader({ back, actions }) {
  const { user, logout } = useAuth();

  return (
    <header className="border-b border-surface-border bg-white">
      <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
        <div>
          {back || (
            <>
              <h1 className="text-base font-semibold tracking-tight text-primary">
                Application Development Course Portal
              </h1>
              <p className="mt-0.5 text-xs text-ink-muted">
                {user?.name} · {user?.email}
              </p>
            </>
          )}
        </div>
        <div className="flex items-center gap-2">
          {actions}
          <button
            onClick={logout}
            className="rounded border border-surface-border px-3 py-1.5 text-xs font-medium text-ink-muted transition-colors hover:bg-surface-light hover:text-ink"
          >
            Log Out
          </button>
        </div>
      </div>
    </header>
  );
}

export default AppHeader;
