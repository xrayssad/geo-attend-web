import { FormEvent, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { UserPlus } from 'lucide-react'
import { api, ApiError, errorMessage } from '@/lib/api'
import type { AuthResponse } from '@/lib/types'
import { Button, Field } from '@/shared/ui/kit'
import { AuthHero } from './AuthHero'

const PASSWORD_RE = /^(?=.*[A-Za-z])(?=.*\d).{8,100}$/

export function RegisterPage() {
  const navigate = useNavigate()
  const [form, setForm] = useState({ fullName: '', email: '', employeeCode: '', phone: '', department: '', password: '', confirm: '' })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm(f => ({ ...f, [k]: e.target.value }))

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

  return (
    <div className="auth">
      <AuthHero />
      <div className="auth-panel">
        <form className="auth-form" onSubmit={submit} noValidate style={{ maxWidth: 440 }}>
          <div>
            <h2>Create your account</h2>
            <p className="muted">An administrator approves new accounts before first use.</p>
          </div>
          {error && <div className="alert alert-danger">{error}</div>}
          <div className="form-grid">
            <Field label="Full name" error={errors.fullName} className="span-2">
              <input className="input" autoComplete="name" value={form.fullName} onChange={set('fullName')} autoFocus />
            </Field>
            <Field label="Work email" error={errors.email} className="span-2">
              <input className="input" type="email" autoComplete="email" inputMode="email" value={form.email} onChange={set('email')} />
            </Field>
            <Field label="Employee number" error={errors.employeeCode}>
              <input className="input" value={form.employeeCode} onChange={set('employeeCode')} />
            </Field>
            <Field label="Phone (optional)" error={errors.phone}>
              <input className="input" type="tel" autoComplete="tel" value={form.phone} onChange={set('phone')} />
            </Field>
            <Field label="Department (optional)" error={errors.department} className="span-2">
              <input className="input" value={form.department} onChange={set('department')} />
            </Field>
            <Field label="Password" error={errors.password} hint="At least 8 characters, with a letter and a number">
              <input className="input" type="password" autoComplete="new-password" value={form.password} onChange={set('password')} />
            </Field>
            <Field label="Confirm password" error={errors.confirm}>
              <input className="input" type="password" autoComplete="new-password" value={form.confirm} onChange={set('confirm')} />
            </Field>
          </div>
          <Button type="submit" size="lg" loading={busy}>
            {!busy && <UserPlus size={16} />} Create account
          </Button>
          <p className="muted small" style={{ textAlign: 'center' }}>
            Already registered? <Link to="/login">Sign in</Link>
          </p>
        </form>
      </div>
    </div>
  )
}
