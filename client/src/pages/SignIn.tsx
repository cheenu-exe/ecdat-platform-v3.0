import { useEffect, useState } from "react";
import { ArrowRight, Compass, Loader2, LockKeyhole } from "lucide-react";
import { startLogin } from "@/const";
import { supabase } from "@/lib/supabase";
import "./SignIn.css";

type SignInProps = {
  loading?: boolean;
  verificationError?: boolean;
  onRetry: () => void;
};

export default function SignIn({ loading, verificationError, onRetry }: SignInProps) {
  const [starting, setStarting] = useState(false);
  const [hasSession, setHasSession] = useState(false);
  const [callbackFailed] = useState(() => {
    const url = new URL(window.location.href);
    return url.searchParams.has("error") || new URLSearchParams(url.hash.slice(1)).has("error");
  });

  useEffect(() => {
    if (loading || !supabase) return;
    let active = true;
    void supabase.auth.getSession().then(({ data }) => {
      if (active) setHasSession(Boolean(data.session));
    }).catch(() => {});
    return () => { active = false; };
  }, [loading]);

  async function handleLogin() {
    setStarting(true);
    try {
      await startLogin();
    } finally {
      setStarting(false);
    }
  }

  const unableToVerify = !loading && (verificationError || hasSession);

  return (
    <main className="ecdat-auth">
      <header className="ecdat-auth-brand">
        <span className="ecdat-auth-mark"><Compass size={25} strokeWidth={2.6} /></span>
        <span><strong>ECDAT</strong><small>Cryptographic intelligence</small></span>
      </header>
      <div className="ecdat-auth-content">
        <section className="ecdat-auth-intro">
          <div className="ecdat-auth-kicker"><span /> Enterprise cryptographic discovery &amp; analysis</div>
          <h1>Understand your<br />cryptographic<br /><em>exposure.</em></h1>
          <p>Discover cryptographic assets, assess quantum risk, and plan secure migrations in one protected workspace.</p>
          <div className="ecdat-auth-labels"><span>Discover</span><span>Assess</span><span>Migrate</span></div>
        </section>
        <section className="ecdat-auth-panel" aria-labelledby="sign-in-title">
          <div className="ecdat-auth-lock"><LockKeyhole size={23} /></div>
          <h2 id="sign-in-title">Sign in to ECDAT</h2>
          <p>Access your workspace and saved cryptographic assessments.</p>
          {loading ? (
            <div className="ecdat-auth-status" role="status"><Loader2 className="ecdat-auth-spin" size={19} /> Verifying your session…</div>
          ) : (
            <>
              {unableToVerify && <div className="ecdat-auth-alert" role="alert">Your workspace session could not be verified. Check your connection or contact the workspace administrator.<button className="ecdat-auth-retry" onClick={onRetry}>Retry verification</button></div>}
              {!unableToVerify && callbackFailed && <div className="ecdat-auth-alert" role="alert">Google sign-in was not completed. Please try again.</div>}
              {!supabase && <div className="ecdat-auth-alert" role="alert">Google sign-in is not configured. Contact the workspace administrator.</div>}
              <button className="ecdat-auth-google" disabled={starting || !supabase} onClick={handleLogin}>
                <span className="ecdat-auth-google-letter" aria-hidden="true">G</span>
                <span>{starting ? "Connecting to Google…" : "Continue with Google"}</span>
                {starting ? <Loader2 size={18} className="ecdat-auth-spin" /> : <ArrowRight size={18} />}
              </button>
            </>
          )}
          <div className="ecdat-auth-note"><LockKeyhole size={14} /> Authentication is required to access ECDAT.</div>
        </section>
      </div>
      <footer className="ecdat-auth-footer">ECDAT <span>·</span> Enterprise Cryptographic Discovery &amp; Analysis</footer>
    </main>
  );
}
