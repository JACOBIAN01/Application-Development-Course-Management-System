import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import AppHeader from "../components/AppHeader";

function ProfilePage() {
  const navigate = useNavigate();
  const { user, updateEmail } = useAuth();
  const [email, setEmail] = useState(user?.email || "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setSuccess(false);
    try {
      await updateEmail(email.trim());
      setSuccess(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="min-h-screen bg-surface-subtle">
      <AppHeader
        back={
          <button onClick={() => navigate(-1)} className="text-sm font-medium text-accent hover:underline">
            ← Back
          </button>
        }
      />

      <main className="mx-auto max-w-2xl px-6 py-8">
        <h1 className="text-lg font-semibold text-ink">Profile</h1>
        <p className="mt-1 text-sm text-ink-muted">
          {user?.role === "student"
            ? "If your email doesn't match your official campus email, you won't be assigned a campus. Update it below to fix that."
            : "Update your account email."}
        </p>

        <section className="mt-6 rounded-md border border-surface-border bg-white p-5">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="email" className="block text-sm font-medium text-ink">
                Email
              </label>
              <input
                id="email"
                type="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className="mt-1 w-full rounded-md border border-surface-border px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
              />
            </div>

            {error && <p className="text-sm text-danger">{error}</p>}
            {success && <p className="text-sm text-success">Email updated successfully.</p>}

            <button
              type="submit"
              disabled={saving}
              className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-primary/90 disabled:opacity-60"
            >
              {saving ? "Saving..." : "Save"}
            </button>
          </form>
        </section>
      </main>
    </div>
  );
}

export default ProfilePage;
