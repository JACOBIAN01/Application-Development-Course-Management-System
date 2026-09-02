import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import Modal from "../components/Modal";

// Mirrors authController.isInstructorEmail server-side: registrants from
// this domain become instructor accounts and never need a URN. Every
// other registrant becomes a student account, where URN is mandatory.
const INSTRUCTOR_EMAIL_DOMAIN = "newtonschool.co";

function isUrnRequired(email) {
  return !email.toLowerCase().trim().endsWith(`@${INSTRUCTOR_EMAIL_DOMAIN}`);
}

function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [urn, setUrn] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [showUrnRequiredModal, setShowUrnRequiredModal] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError(null);

    if (isUrnRequired(email) && !urn.trim()) {
      setShowUrnRequiredModal(true);
      return;
    }

    setSubmitting(true);
    try {
      await register(name, email, password, urn.trim() || undefined);
      navigate("/", { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-surface-subtle px-4">
      <div className="w-full max-w-sm rounded-md border border-surface-border bg-white p-8">
        <h1 className="text-lg font-semibold text-primary">ADCMS</h1>
        <p className="mt-1 text-sm text-ink-muted">Create your student account</p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label htmlFor="name" className="block text-sm font-medium text-ink">
              Name
            </label>
            <input
              id="name"
              type="text"
              autoComplete="name"
              required
              value={name}
              onChange={(event) => setName(event.target.value)}
              className="mt-1 w-full rounded-md border border-surface-border px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
            />
          </div>

          <div>
            <label htmlFor="email" className="block text-sm font-medium text-ink">
              Email
            </label>
            <input
              id="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="mt-1 w-full rounded-md border border-surface-border px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
            />
          </div>

          <div>
            <label htmlFor="urn" className="block text-sm font-medium text-ink">
              URN Number
            </label>
            <input
              id="urn"
              type="text"
              autoComplete="off"
              value={urn}
              onChange={(event) => setUrn(event.target.value)}
              className="mt-1 w-full rounded-md border border-surface-border px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
            />
            <p className="mt-1 text-xs text-ink-muted">Required for student accounts.</p>
          </div>

          <div>
            <label htmlFor="password" className="block text-sm font-medium text-ink">
              Password
            </label>
            <input
              id="password"
              type="password"
              autoComplete="new-password"
              required
              minLength={8}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="mt-1 w-full rounded-md border border-surface-border px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
            />
            <p className="mt-1 text-xs text-ink-muted">At least 8 characters.</p>
          </div>

          {error && <p className="text-sm text-danger">{error}</p>}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-md bg-primary px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-primary/90 disabled:opacity-60"
          >
            {submitting ? "Creating account..." : "Create Account"}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-ink-muted">
          Already have an account?{" "}
          <Link to="/login" className="font-medium text-accent hover:underline">
            Sign in
          </Link>
        </p>
      </div>

      {showUrnRequiredModal && (
        <Modal onClose={() => setShowUrnRequiredModal(false)} ariaLabel="URN Number Required">
          <h2 className="text-base font-semibold text-ink">URN Number Required</h2>
          <p className="mt-2 text-sm text-ink-muted">
            A URN Number is required to create a student account. Please enter your URN Number to
            continue.
          </p>
          <button
            onClick={() => setShowUrnRequiredModal(false)}
            className="mt-4 w-full rounded-md bg-primary px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-primary/90"
          >
            Got it
          </button>
        </Modal>
      )}
    </main>
  );
}

export default RegisterPage;
