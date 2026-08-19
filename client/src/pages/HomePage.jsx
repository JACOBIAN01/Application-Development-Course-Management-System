import { useAuth } from "../context/AuthContext";
import DashboardPage from "./DashboardPage";
import StudentListPage from "./StudentListPage";

function HomePage() {
  const { user } = useAuth();

  if (user?.role === "student") {
    return <DashboardPage />;
  }

  return <StudentListPage />;
}

export default HomePage;
