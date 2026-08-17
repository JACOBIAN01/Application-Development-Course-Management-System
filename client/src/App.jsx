import { useEffect, useState } from "react";

function App() {
  const [status, setStatus] = useState("checking...");

  useEffect(() => {
    fetch("/api/health")
      .then((res) => res.json())
      .then((data) => setStatus(data.status))
      .catch(() => setStatus("unavailable"));
  }, []);

  return (
    <main className="min-h-screen bg-white flex items-center justify-center">
      <div className="rounded-md border border-surface-border bg-surface-subtle px-8 py-6 text-center">
        <h1 className="text-xl font-semibold text-primary">AD Portal</h1>
        <p className="mt-2 text-sm text-ink-muted">API status: {status}</p>
      </div>
    </main>
  );
}

export default App;
