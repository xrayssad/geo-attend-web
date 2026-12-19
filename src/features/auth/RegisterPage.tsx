import { FormEvent, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Eye, EyeOff } from 'lucide-react'
import { api, ApiError, errorMessage } from '@/lib/api'
import type { AuthResponse } from '@/lib/types'
import { TerminalAuth, TermField } from './TerminalAuth'

const PASSWORD_RE = /^(?=.*[A-Za-z])(?=.*\d).{8,100}$/

type Form = { fullName: string; email: string; employeeCode: string; phone: string; department: string; password: string; confirm: string }

export function RegisterPage() {
  const navigate = useNavigate()
  const [form, setForm] = useState<Form>({ fullName: '', email: '', employeeCode: '', phone: '', department: '', password: '', confirm: '' })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [show, setShow] = useState(false)

  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setForm(f => ({ ...f, [k]: e.target.value }))
    if (errors[k]) setErrors(({ [k]: _gone, ...rest }) => rest)
  }

  function validate() {
    const e: Record<string, string> = {}
    if (form.fullName.trim().length < 2) e.fullName = 'Enter your full name'
    if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) e.email = 'Enter a valid email'
    if (form.employeeCode.trim().length < 2) e.employeeCode = 'Enter your employee number'
    if (!PASSWORD_RE.test(form.password)) e.password = 'At least 8 characters, with a letter and a number'
    if (form.confirm !== form.password) e.confirm = 'Passwords do not match'
    setErrors(e)
    return Object.keys(e).length === 0
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!validate()) return
    setBusy(true)
    setError(null)
    try {
      const { confirm: _confirm, ...body } = form
      const res = await api.post<AuthResponse>('/auth/register', {
        ...body,
        fullName: body.fullName.trim(),
        email: body.email.trim(),
        employeeCode: body.employeeCode.trim(),
      })
      navigate('/login', {
        replace: true,
        state: { notice: res.message ?? 'Account created. You can sign in once an administrator approves it.' },
      })
    } catch (err) {
      if (err instanceof ApiError && Object.keys(err.fields).length) setErrors(err.fields)
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const aria = (k: keyof Form) => (errors[k] ? { 'aria-invalid': true, 'aria-describedby': `reg-${k}-err` } : {})

  return (
    <TerminalAuth
      wide
      eyebrow="REGISTRATION · NEW EMPLOYEE"
      title={
        <>
          Request access to
          <br />
          your attendance account.
        </>
      }
      blurb="Register with your work email and employee number. An administrator reviews every new account before it can sign in or check in."
      info={[
        ['approval', 'admin required'],
        ['password', '8+ chars · letter · digit'],
      ]}
      prompt="register@geoattend ~ new-user"
    >
      {error && (
        <div className="tl-msg err" role="alert">
          <b>[ERR]</b>
          {error}
        </div>
      )}

      <form onSubmit={submit} noValidate className="tl-form">
        <div className="tl-grid2">
          <TermField id="reg-fullName" label="Full name" glyph=">" error={errors.fullName} span2>
            <input id="reg-fullName" autoComplete="name" placeholder="Jane Doe" value={form.fullName} onChange={set('fullName')} autoFocus {...aria('fullName')} />
          </TermField>
          <TermField id="reg-email" label="Work email" glyph="~$" error={errors.email} span2>
            <input
              id="reg-email"
              type="email"
              inputMode="email"
              autoComplete="email"
              placeholder="you@company.com"
              value={form.email}
              onChange={set('email')}
              {...aria('email')}
            />
          </TermField>
          <TermField id="reg-employeeCode" label="Employee no." glyph="id" error={errors.employeeCode}>
            <input id="reg-employeeCode" placeholder="EMP-042" value={form.employeeCode} onChange={set('employeeCode')} {...aria('employeeCode')} />
          </TermField>
          <TermField id="reg-phone" label="Phone (optional)" glyph="+" error={errors.phone}>
            <input id="reg-phone" type="tel" autoComplete="tel" placeholder="255 7xx xxx xxx" value={form.phone} onChange={set('phone')} {...aria('phone')} />
          </TermField>
          <TermField id="reg-department" label="Department (optional)" glyph="/" error={errors.department} span2>
            <input id="reg-department" placeholder="engineering" value={form.department} onChange={set('department')} {...aria('department')} />
          </TermField>
          <TermField id="reg-password" label="Password" glyph="#" error={errors.password}>
            <input
              id="reg-password"
              type={show ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder="••••••••"
              value={form.password}
              onChange={set('password')}
              {...aria('password')}
            />
            <button type="button" className="tl-eye" aria-label={show ? 'Hide passwords' : 'Show passwords'} onClick={() => setShow(s => !s)}>
              {show ? <EyeOff size={15} /> : <Eye size={15} />}
            </button>
          </TermField>
          <TermField id="reg-confirm" label="Confirm" glyph="#" error={errors.confirm}>
            <input
              id="reg-confirm"
              type={show ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder="••••••••"
              value={form.confirm}
              onChange={set('confirm')}
              {...aria('confirm')}
            />
          </TermField>
        </div>
        <button type="submit" className="tl-submit" disabled={busy}>
          {busy ? 'Submitting…' : 'Create account'}
        </button>
      </form>

      <div className="tl-foot">
        <span className="tl-await">
          {busy ? 'submitting request' : 'awaiting details'}
          <span className="tl-cursor" />
        </span>
        <p>
          already registered? <Link to="/login">sign in</Link>
        </p>
      </div>
    </TerminalAuth>
  )
}
