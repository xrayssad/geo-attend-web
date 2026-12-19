import { FormEvent, useEffect, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { Eye, EyeOff } from 'lucide-react'
import { homeFor, useAuth } from '@/lib/auth'
import { ApiError, errorMessage } from '@/lib/api'
import { demoInfo, DemoInfo } from '@/lib/demo'
import { TerminalAuth, TermField } from './TerminalAuth'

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

  useEffect(() => {
    demoInfo().then(setDemo)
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

  return (
    <TerminalAuth
      eyebrow="ATTENDANCE · GEOFENCED"
      title={
        <>
          Sign in to check in
          <br />
          from inside the office.
        </>
      }
      blurb="Check-ins are verified against the office GPS geofence, device and network. Every attempt, accepted or refused, is logged for audit."
      info={[
        ['geofence', 'gps · radius · ip'],
        ['mode', demo?.enabled ? 'public demo' : 'production'],
      ]}
      prompt="auth@geoattend ~ login"
    >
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

      <form onSubmit={submit} noValidate className="tl-form">
        <TermField id="tl-email" label="Email" glyph="~$">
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
        </TermField>
        <TermField id="tl-pass" label="Password" glyph="#">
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
        </TermField>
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
    </TerminalAuth>
  )
}
