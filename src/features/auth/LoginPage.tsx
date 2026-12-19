import { FormEvent, useEffect, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { Eye, EyeOff } from 'lucide-react'
import { homeFor, useAuth } from '@/lib/auth'
import { api, ApiError, errorMessage } from '@/lib/api'
import { demoInfo, DemoInfo } from '@/lib/demo'
import './terminal-login.css'

type ApiState = { kind: 'checking' } | { kind: 'waking' } | { kind: 'online'; ms: number } | { kind: 'offline' }

function PinMark({ className, size }: { className?: string; size?: number }) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 100 100" fill="currentColor" aria-hidden="true">
      <path d="M50 4C31.8 4 17 18.6 17 36.6 17 61 50 96 50 96s33-35 33-59.4C83 18.6 68.2 4 50 4zm0 46a13.5 13.5 0 1 1 0-27 13.5 13.5 0 0 1 0 27z" />
    </svg>
  )
}

const pad = (n: number) => String(n).padStart(2, '0')
const hms = (s: number) => `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`

/** Wall clock + seconds since the page opened, for the status bar and the side panel. */
function useTicker() {
  const [start] = useState(() => Date.now())
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])
  return {
    clock: new Date(now).toLocaleTimeString('en-GB', { hour12: false }),
    session: hms(Math.floor((now - start) / 1000)),
  }
}

export function LoginPage() {
  const { user, login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>((location.state as { notice?: string } | null)?.notice ?? null)
  const [demo, setDemo] = useState<DemoInfo | null>(null)
  const [role, setRole] = useState<string | null>(null)
  const [apiState, setApiState] = useState<ApiState>({ kind: 'checking' })
  const { clock, session } = useTicker()

  // Pings the API (which also wakes a sleeping free-tier server) and loads the demo accounts.
  useEffect(() => {
    let done = false
    const started = performance.now()
    const slow = setTimeout(() => !done && setApiState({ kind: 'waking' }), 2500)
    api
      .get('/health')
      .then(() => setApiState({ kind: 'online', ms: Math.round(performance.now() - started) }))
      .catch(() => setApiState({ kind: 'offline' }))
      .finally(() => {
        done = true
        clearTimeout(slow)
      })
    demoInfo().then(setDemo)
    return () => clearTimeout(slow)
  }, [])

  if (user) return <Navigate to={homeFor(user.role)} replace />

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      const res = await login(email.trim(), password)
      if (!res.token) {
        setNotice(res.message ?? 'Your account is waiting for approval by an administrator.')
        return
      }
      const from = (location.state as { from?: string } | null)?.from
      navigate(from && from.startsWith('/app') ? from : homeFor(res.user.role), { replace: true })
    } catch (err) {
      setError(err instanceof ApiError && err.status === 0 ? err.message : errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  function pickRole(r: string) {
    const acc = demo?.accounts.find(a => a.role === r)
    if (!acc) return
    setRole(r)
    setEmail(acc.email)
    setPassword(demo?.password ?? '')
    setError(null)
  }

  const status =
    apiState.kind === 'online'
      ? { cls: 'tl-ok', label: 'API ONLINE', info: `online · ${apiState.ms} ms` }
      : apiState.kind === 'waking'
        ? { cls: 'tl-warn', label: 'WAKING SERVER', info: 'waking up…' }
        : apiState.kind === 'offline'
          ? { cls: 'tl-bad', label: 'API OFFLINE', info: 'unreachable' }
          : { cls: 'tl-warn', label: 'CONNECTING', info: 'checking…' }

  return (
    <div className="tl">
      <div className="tl-grid" />
      <div className="tl-scan" />

      <header className="tl-bar">
        <div className="tl-brand">
          <PinMark size={14} />
          <b>GEOATTEND</b>
          <span className="tl-sub">VERIFIED ATTENDANCE // ACCESS CONTROL</span>
        </div>
        <div className="tl-meta">
          <span className={status.cls}>
            <span className="tl-dot" />
            {status.label}
          </span>
          <span className="tl-clock">{clock}</span>
        </div>
      </header>

      <main className="tl-stage">
        <div className="tl-panel">
          <section className="tl-identity">
            <div>
              <PinMark className="tl-logo" />
              <div className="tl-eyebrow">ATTENDANCE · GEOFENCED</div>
              <h1>
                Sign in to check in
                <br />
                from inside the office.
              </h1>
              <p>
                Check-ins are verified against the office GPS geofence, device and network. Every attempt, accepted or
                refused, is logged for audit.
              </p>
            </div>
            <div className="tl-sysinfo">
              <div>
                <span>api</span>
                <span className={status.cls}>{status.info}</span>
              </div>
              <div>
                <span>geofence</span>
                <span>gps · radius · ip</span>
              </div>
              <div>
                <span>mode</span>
                <span>{demo?.enabled ? 'public demo' : 'production'}</span>
              </div>
              <div>
                <span>session</span>
                <span>{session}</span>
              </div>
            </div>
          </section>

          <div className="tl-divider" />

          <section className="tl-login">
            <div className="tl-head">auth@geoattend ~ login</div>

            {demo?.enabled && (
              <>
                <div className="tl-roles" role="group" aria-label="Demo account">
                  {demo.accounts.map(a => (
                    <button
                      key={a.role}
                      type="button"
                      className={role === a.role ? 'active' : ''}
                      aria-pressed={role === a.role}
                      title={`${a.name} (${a.email})`}
                      disabled={busy}
                      onClick={() => pickRole(a.role)}
                    >
                      {a.role}
                    </button>
                  ))}
                </div>
                <div className="tl-roles-note">
                  live demo: pick a role to fill in its account · password <code>{demo.password}</code>
                </div>
              </>
            )}

            {apiState.kind === 'waking' && (
              <div className="tl-msg warn" role="status">
                <b>[WAIT]</b>The server is waking up (free hosting sleeps when idle). This can take up to a minute.
              </div>
            )}
            {notice && (
              <div className="tl-msg" role="status">
                <b>[INFO]</b>
                {notice}
              </div>
            )}
            {error && (
              <div className="tl-msg err" role="alert">
                <b>[ERR]</b>
                {error}
              </div>
            )}

            <form onSubmit={submit} noValidate style={{ display: 'flex', flexDirection: 'column' }}>
              <div className="tl-field">
                <label htmlFor="tl-email">Email</label>
                <div className="tl-row">
                  <span>~$</span>
                  <input
                    id="tl-email"
                    type="email"
                    inputMode="email"
                    autoComplete="username"
                    placeholder="you@company.com"
                    value={email}
                    onChange={e => {
                      setEmail(e.target.value)
                      setRole(null)
                    }}
                    required
                    autoFocus
                  />
                </div>
              </div>
              <div className="tl-field">
                <label htmlFor="tl-pass">Password</label>
                <div className="tl-row">
                  <span>#</span>
                  <input
                    id="tl-pass"
                    type={show ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder="••••••••••"
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    required
                  />
                  <button
                    type="button"
                    className="tl-eye"
                    aria-label={show ? 'Hide password' : 'Show password'}
                    onClick={() => setShow(s => !s)}
                  >
                    {show ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              </div>
              <button type="submit" className="tl-submit" disabled={busy || !email || !password}>
                {busy ? 'Verifying…' : 'Authenticate'}
              </button>
            </form>

            <div className="tl-foot">
              <span className="tl-await">
                {busy ? 'verifying credentials' : 'awaiting credentials'}
                <span className="tl-cursor" />
              </span>
              <p>
                new employee? <Link to="/register">create an account</Link>
              </p>
            </div>
          </section>
        </div>
      </main>
    </div>
  )
}
