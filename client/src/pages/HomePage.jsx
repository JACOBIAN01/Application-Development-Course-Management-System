import { Suspense, lazy } from "react";
import { useAuth } from "../context/AuthContext";
import DashboardPage from "./DashboardPage";
import { ROLES } from "../constants/roles";

// Staff home loads on demand so students never download it.
const StudentListPage = lazy(() => import("./StudentListPage"));

function HomePage() {
  const { user } = useAuth();

  if (user?.role === ROLES.STUDENT) {
    return <DashboardPage />;
  }

  return (
    <Suspense fallback={null}>
      <StudentListPage />
    </Suspense>
  );
}

export default HomePage;
