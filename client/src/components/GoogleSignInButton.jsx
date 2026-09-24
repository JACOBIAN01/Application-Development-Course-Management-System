import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

const CLIENT_ID = import.meta.env.VITE_GOOGLE_OAUTH_CLIENT_ID;
const SCRIPT_POLL_MS = 100;

// Renders nothing until Google Cloud OAuth credentials are configured
// (VITE_GOOGLE_OAUTH_CLIENT_ID unset) - progressive enhancement so this
// ships safely before that one-time setup step is done, matching the
// app's existing pattern of environment-dependent behavior.
function GoogleSignInButton() {
  const { googleSignIn } = useAuth();
  const navigate = useNavigate();
  const buttonRef = useRef(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!CLIENT_ID) {
      return;
    }

    let cancelled = false;
    let pollTimer = null;

    function renderGoogleButton() {
      if (cancelled || !buttonRef.current) {
        return;
      }

      window.google.accounts.id.initialize({
        client_id: CLIENT_ID,
        callback: async (response) => {
          setError(null);
          try {
            await googleSignIn(response.credential);
            navigate("/", { replace: true });
          } catch (err) {
            setError(err.message);
          }
        },
      });

      // The index.html script tag is async/defer, so it may not be ready
      // on first mount, and React StrictMode's dev-only double-invoke can
      // otherwise call initialize/renderButton twice on the same node -
      // clearing it first keeps this idempotent either way.
      buttonRef.current.innerHTML = "";
      window.google.accounts.id.renderButton(buttonRef.current, {
        theme: "outline",
        size: "large",
        width: 320,
      });
    }

    function waitForScript() {
      if (window.google?.accounts?.id) {
        renderGoogleButton();
      } else {
        pollTimer = setTimeout(waitForScript, SCRIPT_POLL_MS);
      }
    }

    waitForScript();

    return () => {
      cancelled = true;
      if (pollTimer) {
        clearTimeout(pollTimer);
      }
    };
  }, [googleSignIn, navigate]);

  if (!CLIENT_ID) {
    return null;
  }

  return (
    <div className="mt-4">
      <div className="relative flex items-center py-2">
        <div className="flex-1 border-t border-surface-border" />
        <span className="mx-3 text-xs uppercase tracking-wide text-ink-muted">Or</span>
        <div className="flex-1 border-t border-surface-border" />
      </div>
      <div ref={buttonRef} className="flex justify-center" />
      {error && <p className="mt-2 text-center text-sm text-danger">{error}</p>}
    </div>
  );
}

export default GoogleSignInButton;
