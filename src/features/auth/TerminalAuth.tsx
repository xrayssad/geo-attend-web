import { ReactNode, useEffect, useState } from 'react'
import { api } from '@/lib/api'
import './terminal-login.css'

type ApiState = { kind: 'checking' } | { kind: 'waking' } | { kind: 'online'; ms: number } | { kind: 'offline' }

export function PinMark({ className, size }: { className?: string; size?: number }) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 100 100" fill="currentColor" aria-hidden="true">
      <path d="M50 4C31.8 4 17 18.6 17 36.6 17 61 50 96 50 96s33-35 33-59.4C83 18.6 68.2 4 50 4zm0 46a13.5 13.5 0 1 1 0-27 13.5 13.5 0 0 1 0 27z" />
    </svg>
  )
}

const pad = (n: number) => String(n).padStart(2, '0')
const hms = (s: number) => `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`

/** Wall clock + seconds since the page opened. */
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

/** Pings the API once; this also wakes a sleeping free-tier server. */
function useApiStatus() {
  const [state, setState] = useState<ApiState>({ kind: 'checking' })
  useEffect(() => {
    let done = false
    const started = performance.now()
    const slow = setTimeout(() => !done && setState({ kind: 'waking' }), 2500)
    api
      .get('/health')
      .then(() => setState({ kind: 'online', ms: Math.round(performance.now() - started) }))
      .catch(() => setState({ kind: 'offline' }))
      .finally(() => {
        done = true
        clearTimeout(slow)
      })
    return () => clearTimeout(slow)
  }, [])
  return state
}

/** Terminal-style frame shared by the sign-in and registration pages. */
export function TerminalAuth({
  eyebrow,
  title,
  blurb,
  info,
  prompt,
  wide = false,
  children,
}: {
  eyebrow: string
  title: ReactNode
  blurb: ReactNode
  /** Extra label/value rows for the side panel, shown between "api" and "session". */
  info: [string, ReactNode][]
  prompt: string
  wide?: boolean
  children: ReactNode
}) {
  const apiState = useApiStatus()
  const { clock, session } = useTicker()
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
        <div className={`tl-panel${wide ? ' tl-wide' : ''}`}>
          <section className="tl-identity">
            <div>
              <PinMark className="tl-logo" />
              <div className="tl-eyebrow">{eyebrow}</div>
              <h1>{title}</h1>
              <p>{blurb}</p>
            </div>
            <div className="tl-sysinfo">
              <div>
                <span>api</span>
                <span className={status.cls}>{status.info}</span>
              </div>
              {info.map(([k, v]) => (
                <div key={k}>
                  <span>{k}</span>
                  <span>{v}</span>
                </div>
              ))}
              <div>
                <span>session</span>
                <span>{session}</span>
              </div>
            </div>
          </section>

          <div className="tl-divider" />

          <section className="tl-login">
            <div className="tl-head">{prompt}</div>
            {apiState.kind === 'waking' && (
              <div className="tl-msg warn" role="status">
                <b>[WAIT]</b>The server is waking up (free hosting sleeps when idle). This can take up to a minute.
              </div>
            )}
            {children}
          </section>
        </div>
      </main>
    </div>
  )
}

/** One terminal input row with a prompt glyph, label and optional error / hint. */
export function TermField({
  id,
  label,
  glyph,
  error,
  hint,
  span2 = false,
  children,
}: {
  id: string
  label: string
  glyph: string
  error?: string
  hint?: string
  span2?: boolean
  children: ReactNode
}) {
  return (
    <div className={`tl-field${span2 ? ' tl-span2' : ''}`}>
      <label htmlFor={id}>{label}</label>
      <div className={`tl-row${error ? ' invalid' : ''}`}>
        <span>{glyph}</span>
        {children}
      </div>
      {error ? (
        <div className="tl-field-err" id={`${id}-err`}>
          ! {error}
        </div>
      ) : hint ? (
        <div className="tl-field-hint">{hint}</div>
      ) : null}
    </div>
  )
}
