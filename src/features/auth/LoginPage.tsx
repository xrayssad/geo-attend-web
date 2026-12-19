import { FormEvent, useEffect, useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { Eye, EyeOff, LogIn, PlayCircle } from "lucide-react";
import { homeFor, useAuth } from "@/lib/auth";
import { ApiError, errorMessage } from "@/lib/api";
import { Button, Field } from "@/shared/ui/kit";
import { AuthHero } from "./AuthHero";
import { demoInfo, DemoInfo } from "@/lib/demo";

export function LoginPage() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(
    (location.state as { notice?: string } | null)?.notice ?? null,
  );

  const [demo, setDemo] = useState<DemoInfo | null>(null);
  const [waking, setWaking] = useState(false);

  // Also wakes the free-tier server: if it is asleep, say so instead of looking broken.
  useEffect(() => {
    let done = false;
    const t = setTimeout(() => !done && setWaking(true), 2500);
    demoInfo().then((d) => {
      done = true;
      clearTimeout(t);
      setWaking(false);
      setDemo(d);
    });
    return () => clearTimeout(t);
  }, []);

  if (user) return <Navigate to={homeFor(user.role)} replace />;

  async function signIn(mail: string, pass: string) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await login(mail.trim(), pass);
      if (!res.token) {
        setNotice(
          res.message ??
            "Your account is waiting for approval by an administrator.",
        );
        return;
      }
      const from = (location.state as { from?: string } | null)?.from;
      navigate(
        from && from.startsWith("/app") ? from : homeFor(res.user.role),
        { replace: true },
      );
    } catch (err) {
      setError(
        err instanceof ApiError && err.status === 0
          ? err.message
          : errorMessage(err),
      );
    } finally {
      setBusy(false);
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    signIn(email, password);
  }

  return (
    <div className="auth">
      <AuthHero />
      <div className="auth-panel">
        <form className="auth-form" onSubmit={submit} noValidate>
          <div>
            <h2>Sign in</h2>
            <p className="muted">Use the email your employer registered.</p>
          </div>
          {waking && (
            <div className="alert alert-info">
              The server is waking up (free hosting sleeps when idle). This can
              take up to a minute.
            </div>
          )}
          {demo?.enabled && (
            <div className="alert alert-info" style={{ display: "block" }}>
              <div className="row" style={{ gap: 6, marginBottom: 8 }}>
                <PlayCircle size={16} /> <strong>Live demo</strong>: sign in
                with one click as
              </div>
              <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
                {demo.accounts.map((a) => (
                  <Button
                    key={a.email}
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={busy}
                    title={`${a.name} (${a.email})`}
                    onClick={() => {
                      setEmail(a.email);
                      setPassword(demo.password ?? "");
                      signIn(a.email, demo.password ?? "");
                    }}
                  >
                    {a.role.charAt(0) + a.role.slice(1).toLowerCase()}
                  </Button>
                ))}
              </div>
              <div className="small" style={{ marginTop: 8, opacity: 0.85 }}>
                Password for all: <code>{demo.password}</code>. Demo data resets
                when the server restarts.
              </div>
            </div>
          )}
          {notice && <div className="alert alert-info">{notice}</div>}
          {error && <div className="alert alert-danger">{error}</div>}
          <Field label="Email">
            <input
              className="input"
              type="email"
              autoComplete="username"
              inputMode="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoFocus
            />
          </Field>
          <Field label="Password">
            <div style={{ position: "relative" }}>
              <input
                className="input"
                type={show ? "text" : "password"}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                style={{ paddingRight: 40 }}
              />
              <button
                type="button"
                className="icon-btn"
                aria-label={show ? "Hide password" : "Show password"}
                onClick={() => setShow((s) => !s)}
                style={{
                  position: "absolute",
                  right: 6,
                  top: "50%",
                  transform: "translateY(-50%)",
                }}
              >
                {show ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </Field>
          <Button
            type="submit"
            size="lg"
            loading={busy}
            disabled={!email || !password}
          >
            {!busy && <LogIn size={16} />} Sign in
          </Button>
          <p className="muted small" style={{ textAlign: "center" }}>
            New employee? <Link to="/register">Create an account</Link>
          </p>
        </form>
      </div>
    </div>
  );
}
