import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { getMyVivaStatus } from "../api/viva";
import { useAuth } from "./AuthContext";
import { ROLES } from "../constants/roles";

const VivaContext = createContext(null);

// One shared viva status for a student: the "Your Viva" tab, its panel and
// the navbar badge all read from here, so a booking updates all three.
// Same once-per-session pattern as StreakContext.
export function VivaProvider({ children }) {
  const { user } = useAuth();
  const [status, setStatus] = useState(null);
  // Server time minus browser time, so a wrong laptop clock can't open or
  // close the Join button at the wrong moment.
  const clockOffset = useRef(0);

  const refresh = useCallback(() => {
    if (user?.role !== ROLES.STUDENT) {
      setStatus(null);
      return Promise.resolve(null);
    }
    return getMyVivaStatus().then((data) => {
      clockOffset.current = new Date(data.status.serverNow).getTime() - Date.now();
      setStatus(data.status);
      return data.status;
    });
  }, [user]);

  useEffect(() => {
    refresh().catch(() => {
      // Informational - a failure just keeps the viva UI hidden.
    });
  }, [refresh]);

  const serverNow = useCallback(() => Date.now() + clockOffset.current, []);

  return <VivaContext.Provider value={{ status, refresh, serverNow }}>{children}</VivaContext.Provider>;
}

export function useViva() {
  const ctx = useContext(VivaContext);
  if (!ctx) {
    throw new Error("useViva must be used within VivaProvider");
  }
  return ctx;
}

// Re-renders every second with the server-corrected time.
export function useServerClock() {
  const { serverNow } = useViva();
  const [now, setNow] = useState(() => serverNow());
  useEffect(() => {
    const id = setInterval(() => setNow(serverNow()), 1000);
    return () => clearInterval(id);
  }, [serverNow]);
  return now;
}
