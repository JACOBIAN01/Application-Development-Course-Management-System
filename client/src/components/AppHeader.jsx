import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import RoleBadge from "./RoleBadge";
import CampusBadge from "./CampusBadge";
import StreakBadge from "./StreakBadge";
import VivaBadge from "./VivaBadge";
import { ROLES } from "../constants/roles";

// `nav` (staff pages only) sits in the same row, between the title and
// the account controls.
function AppHeader({ back, actions, nav }) {
  const { user, logout } = useAuth();
  const needsCampusEmail = user?.role === ROLES.STUDENT && !user?.campus;
  const needsUrn = user?.role === ROLES.STUDENT && !user?.urn;

  let profileWarning = null;
  if (needsCampusEmail && needsUrn) {
    profileWarning = {
      message: "Please update your email to your official campus email and add your URN Number.",
      linkLabel: "Update Profile",
    };
  } else if (needsCampusEmail) {
    profileWarning = { message: "Please edit your email to your official campus email.", linkLabel: "Update Email" };
  } else if (needsUrn) {
    profileWarning = { message: "Please add your URN Number to your profile.", linkLabel: "Add URN" };
  }

  return (
    <header className="sticky top-0 z-20 border-b border-surface-border bg-white/70 backdrop-blur-md backdrop-saturate-150">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-x-6 gap-y-3 px-6 py-4">
        <div className="shrink-0">
          {back || (
            <>
              <h1 className="text-base font-semibold tracking-tight text-primary">
                Application Development Course Management System
              </h1>
              <p className="mt-0.5 flex items-center gap-2 text-xs text-ink-muted">
                <span>
                  {user?.name} · {user?.email}
                </span>
                <RoleBadge role={user?.role} />
                <CampusBadge campus={user?.campus} />
              </p>
            </>
          )}
        </div>
        {nav && <div className="order-last w-full min-w-0 xl:order-none xl:w-auto xl:flex-1">{nav}</div>}
        <div className="flex items-center gap-2">
          {user?.role === ROLES.STUDENT && <VivaBadge />}
          {user?.role === ROLES.STUDENT && <StreakBadge />}
          {actions}
          <button
            onClick={logout}
            className="rounded border border-surface-border px-3 py-1.5 text-xs font-medium text-ink-muted transition-colors hover:bg-surface-light hover:text-ink"
          >
            Log Out
          </button>
          <span className="text-[11px] text-ink-muted">v4.0.4</span>
        </div>
      </div>

      {profileWarning && (
        <div className="border-t border-warning/30 bg-warning/10 px-6 py-2">
          <p className="mx-auto flex max-w-[1440px] items-center justify-center gap-2 text-xs font-medium text-warning">
            {profileWarning.message}
            <Link to="/profile" className="underline hover:no-underline">
              {profileWarning.linkLabel}
            </Link>
          </p>
        </div>
      )}
    </header>
  );
}

export default AppHeader;
