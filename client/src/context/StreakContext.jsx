import { createContext, useContext, useEffect, useState } from "react";
import { getMyActivity } from "../api/analytics";
import { useAuth } from "./AuthContext";
import { ROLES } from "../constants/roles";

const StreakContext = createContext(null);

// Fetched once per session here (not inside AppHeader, which every page
// mounts fresh) so navigating between pages doesn't re-request /analytics/me
// on every route change - see StreakBadge for where this is displayed.
export function StreakProvider({ children }) {
  const { user } = useAuth();
  const [currentStreak, setCurrentStreak] = useState(null);

  useEffect(() => {
    if (user?.role !== ROLES.STUDENT) {
      setCurrentStreak(null);
      return;
    }

    getMyActivity()
      .then((data) => setCurrentStreak(data.currentStreak))
      .catch(() => {
        // The navbar streak badge is informational - a failed fetch just
        // means it stays hidden, not a broken page.
      });
  }, [user]);

  return <StreakContext.Provider value={{ currentStreak }}>{children}</StreakContext.Provider>;
}

export function useStreak() {
  const ctx = useContext(StreakContext);
  if (!ctx) {
    throw new Error("useStreak must be used within StreakProvider");
  }
  return ctx;
}
