import { FormEvent, useState } from 'react'
import { KeyRound, Save, Smartphone } from 'lucide-react'
import { api, ApiError, errorMessage } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { fmtDateTime, titleCase } from '@/lib/format'
import type { User } from '@/lib/types'
import { Avatar, Badge, Button, Card, Field, PageHeader } from '@/shared/ui/kit'
import { RoleBadge } from '@/shared/ui/status'
import { useToast } from '@/shared/ui/Toast'

export function ProfilePage() {
  const { user, setUser } = useAuth()
  const { showToast } = useToast()
  const [fullName, setFullName] = useState(user?.fullName ?? '')
  const [phone, setPhone] = useState(user?.phone ?? '')
  const [saving, setSaving] = useState(false)
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '', confirm: '' })
  const [pwErr, setPwErr] = useState<Record<string, string>>({})
  const [pwBusy, setPwBusy] = useState(false)

  if (!user) return null

  async function save(e: FormEvent) {
    e.preventDefault()
    setSaving(true)
    try {
      const u = await api.put<User>('/me', { fullName: fullName.trim(), phone: phone.trim() || null })
      setUser(u)
      showToast('Profile saved', 'success')
    } catch (e) {
      showToast(errorMessage(e), 'error')
    } finally {
      setSaving(false)
    }
  }

  async function changePassword(e: FormEvent) {
    e.preventDefault()
    const errs: Record<string, string> = {}
    if (!/^(?=.*[A-Za-z])(?=.*\d).{8,100}$/.test(pw.newPassword)) errs.newPassword = 'At least 8 characters, with a letter and a number'
    if (pw.confirm !== pw.newPassword) errs.confirm = 'Passwords do not match'
    setPwErr(errs)
    if (Object.keys(errs).length) return
    setPwBusy(true)
    try {
      await api.put('/me/password', { currentPassword: pw.currentPassword, newPassword: pw.newPassword })
      setPw({ currentPassword: '', newPassword: '', confirm: '' })
      showToast('Password changed', 'success')
    } catch (e) {
      if (e instanceof ApiError && Object.keys(e.fields).length) setPwErr(e.fields)
      else setPwErr({ currentPassword: errorMessage(e) })
    } finally {
      setPwBusy(false)
    }
  }

  return (
    <>
      <PageHeader title="Profile" />
      <div className="grid-2">
        <div className="stack">
          <Card>
            <div className="row" style={{ gap: 14 }}>
              <Avatar name={user.fullName} />
              <div style={{ minWidth: 0 }}>
                <div className="row-wrap" style={{ gap: 8 }}>
                  <h2>{user.fullName}</h2>
                  <RoleBadge role={user.role} />
                </div>
                <div className="muted small" style={{ marginTop: 2 }}>{user.email}</div>
              </div>
            </div>
            <div className="divider" style={{ margin: '16px 0' }} />
            <dl className="kv">
              <dt>Employee no.</dt><dd>{user.employeeCode}</dd>
              <dt>Department</dt><dd>{user.department || '—'}</dd>
              <dt>Job title</dt><dd>{user.jobTitle || '—'}</dd>
              <dt>Office</dt><dd>{user.assignedLocationName || 'Any office'}</dd>
              <dt>Account</dt><dd>{titleCase(user.status)}</dd>
              <dt>Last sign-in</dt><dd>{fmtDateTime(user.lastLoginAt)}</dd>
            </dl>
          </Card>
          <Card title={<><Smartphone size={16} /> Attendance device</>}>
            <p className="small muted">
              {user.deviceBound ? (
                <>
                  <Badge tone="success">Registered</Badge> Check-ins are only accepted from the phone you first checked in with. If you change phones, ask an administrator to reset it.
                </>
              ) : (
                <>
                  <Badge tone="neutral">Not yet registered</Badge> The phone you first check in with becomes your attendance device.
                </>
              )}
            </p>
          </Card>
        </div>
        <div className="stack">
          <Card title="Details">
            <form className="stack" onSubmit={save}>
              <Field label="Full name">
                <input className="input" value={fullName} onChange={e => setFullName(e.target.value)} minLength={2} maxLength={100} required />
              </Field>
              <Field label="Phone">
                <input className="input" type="tel" value={phone} onChange={e => setPhone(e.target.value)} maxLength={30} />
              </Field>
              <p className="small faint">Department, job title and office are managed by your administrator.</p>
              <div><Button type="submit" loading={saving}><Save size={15} /> Save</Button></div>
            </form>
          </Card>
          <Card title={<><KeyRound size={16} /> Change password</>}>
            <form className="stack" onSubmit={changePassword}>
              <Field label="Current password" error={pwErr.currentPassword}>
                <input className="input" type="password" autoComplete="current-password" value={pw.currentPassword} onChange={e => setPw({ ...pw, currentPassword: e.target.value })} required />
              </Field>
              <Field label="New password" error={pwErr.newPassword}>
                <input className="input" type="password" autoComplete="new-password" value={pw.newPassword} onChange={e => setPw({ ...pw, newPassword: e.target.value })} required />
              </Field>
              <Field label="Confirm new password" error={pwErr.confirm}>
                <input className="input" type="password" autoComplete="new-password" value={pw.confirm} onChange={e => setPw({ ...pw, confirm: e.target.value })} required />
              </Field>
              <div><Button type="submit" loading={pwBusy}>Change password</Button></div>
            </form>
          </Card>
        </div>
      </div>
    </>
  )
}
