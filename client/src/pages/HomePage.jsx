import { useAuth } from "../context/AuthContext";
import DashboardPage from "./DashboardPage";
import StudentListPage from "./StudentListPage";
import { ROLES } from "../constants/roles";

function HomePage() {
  const { user } = useAuth();

  if (user?.role === ROLES.STUDENT) {
    return <DashboardPage />;
  }

  return <StudentListPage />;
}

export default HomePage;
