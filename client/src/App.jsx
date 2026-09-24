import { Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
import { StreakProvider } from "./context/StreakContext";
import { ToastProvider } from "./context/ToastContext";
import ProtectedRoute from "./components/ProtectedRoute";
import RedirectIfAuthenticated from "./components/RedirectIfAuthenticated";
import LoginPage from "./pages/LoginPage";
import RegisterPage from "./pages/RegisterPage";
import HomePage from "./pages/HomePage";
import ProjectDetailPage from "./pages/ProjectDetailPage";
import StudentProjectsPage from "./pages/StudentProjectsPage";
import SettingsPage from "./pages/SettingsPage";
import AdminAnalyticsPage from "./pages/AdminAnalyticsPage";
import MarksPortalPage from "./pages/MarksPortalPage";
import ActivityPage from "./pages/ActivityPage";
import UserListPage from "./pages/UserListPage";
import CampusListPage from "./pages/CampusListPage";
import ProfilePage from "./pages/ProfilePage";
import { ROLES } from "./constants/roles";

function App() {
  return (
    <AuthProvider>
      <StreakProvider>
        <ToastProvider>
          <Routes>
            <Route
              path="/login"
              element={
                <RedirectIfAuthenticated>
                  <LoginPage />
                </RedirectIfAuthenticated>
              }
            />
            <Route
              path="/register"
              element={
                <RedirectIfAuthenticated>
                  <RegisterPage />
                </RedirectIfAuthenticated>
              }
            />
            <Route
              path="/"
              element={
                <ProtectedRoute>
                  <HomePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/students/:studentId/projects"
              element={
                <ProtectedRoute>
                  <StudentProjectsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/projects/:projectId"
              element={
                <ProtectedRoute>
                  <ProjectDetailPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/settings"
              element={
                <ProtectedRoute roles={[ROLES.ADMIN, ROLES.TEACHER]}>
                  <SettingsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/analytics"
              element={
                <ProtectedRoute roles={[ROLES.ADMIN, ROLES.TEACHER]}>
                  <AdminAnalyticsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/users"
              element={
                <ProtectedRoute roles={[ROLES.ADMIN]}>
                  <UserListPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/campuses"
              element={
                <ProtectedRoute roles={[ROLES.ADMIN]}>
                  <CampusListPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/marks"
              element={
                <ProtectedRoute roles={[ROLES.STUDENT]}>
                  <MarksPortalPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/activity"
              element={
                <ProtectedRoute roles={[ROLES.STUDENT]}>
                  <ActivityPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/profile"
              element={
                <ProtectedRoute>
                  <ProfilePage />
                </ProtectedRoute>
              }
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </ToastProvider>
      </StreakProvider>
    </AuthProvider>
  );
}

export default App;
