import { Suspense, lazy } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
import { StreakProvider } from "./context/StreakContext";
import { VivaProvider } from "./context/VivaContext";
import { ToastProvider } from "./context/ToastContext";
import ProtectedRoute from "./components/ProtectedRoute";
import RedirectIfAuthenticated from "./components/RedirectIfAuthenticated";
import LoginPage from "./pages/LoginPage";
import HomePage from "./pages/HomePage";
import ProjectDetailPage from "./pages/ProjectDetailPage";
import MarksPortalPage from "./pages/MarksPortalPage";
import ActivityPage from "./pages/ActivityPage";
import ProfilePage from "./pages/ProfilePage";
// Staff-only pages load on demand: students never download them, and
// their animation library stays out of the main bundle.
const VivaPage = lazy(() => import("./pages/VivaPage"));
const StudentProjectsPage = lazy(() => import("./pages/StudentProjectsPage"));
const StudentMarksPage = lazy(() => import("./pages/StudentMarksPage"));
const SettingsPage = lazy(() => import("./pages/SettingsPage"));
const AdminAnalyticsPage = lazy(() => import("./pages/AdminAnalyticsPage"));
const UserListPage = lazy(() => import("./pages/UserListPage"));
const CampusListPage = lazy(() => import("./pages/CampusListPage"));
import { ROLES } from "./constants/roles";

function App() {
  return (
    <AuthProvider>
      <StreakProvider>
        <VivaProvider>
        <ToastProvider>
          <Suspense fallback={null}>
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
              path="/students/:studentId/marks"
              element={
                <ProtectedRoute roles={[ROLES.TEACHER, ROLES.ADMIN]}>
                  <StudentMarksPage />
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
              path="/admin/viva"
              element={
                <ProtectedRoute roles={[ROLES.ADMIN, ROLES.TEACHER]}>
                  <VivaPage />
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
          </Suspense>
        </ToastProvider>
        </VivaProvider>
      </StreakProvider>
    </AuthProvider>
  );
}

export default App;
