import { Navigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

// `roles`, when given, restricts the route to those roles - anyone else is
// bounced to "/" the same way each page used to guard itself individually.
function ProtectedRoute({ children, roles }) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center text-sm text-ink-muted">
        Loading...
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (roles && !roles.includes(user.role)) {
    return <Navigate to="/" replace />;
  }

  return children;
}

export default ProtectedRoute;
