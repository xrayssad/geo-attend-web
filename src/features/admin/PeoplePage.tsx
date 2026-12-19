import { FormEvent, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Check, KeyRound, Pencil, Search, Smartphone, UserPlus } from 'lucide-react'
import { api, ApiError, errorMessage } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { fmtDateTime } from './util'
import type { AccountStatus, Office, Role, User } from '@/lib/types'
import { useAsync } from '@/lib/useAsync'
import { Avatar, Badge, Button, Card, Empty, ErrorBox, Field, Loading, Modal, PageHeader } from '@/shared/ui/kit'
import { AccountBadge, RoleBadge } from '@/shared/ui/status'
import { useToast } from '@/shared/ui/Toast'

const PASSWORD_RE = /^(?=.*[A-Za-z])(?=.*\d).{8,100}$/

export function PeoplePage() {
  const { isAdmin } = useAuth()
  const { showToast } = useToast()
  const [params, setParams] = useSearchParams()
  const status = (params.get('status') ?? '') as AccountStatus | ''
  const [q, setQ] = useState('')
  const [term, setTerm] = useState('')
  useEffect(() => {
    const t = setTimeout(() => setTerm(q.trim()), 300)
    return () => clearTimeout(t)
  }, [q])

  const { data, error, loading, reload } = useAsync(() => api.get<User[]>('/admin/users', { q: term, status }), [term, status])
  const offices = useAsync(() => api.get<Office[]>('/admin/locations'), [])
  const [editing, setEditing] = useState<User | 'new' | null>(null)
  const [pwUser, setPwUser] = useState<User | null>(null)

  async function act(u: User, path: string, done: string, confirm?: string) {
    if (confirm && !window.confirm(confirm)) return
    try {
      await api.post(`/admin/users/${u.id}/${path}`)
      showToast(done, 'success')
      reload()
    } catch (e) {
      showToast(errorMessage(e), 'error')
    }
  }

  return (
    <>
      <PageHeader
        title="People"
        subtitle="Employees, their roles, offices and attendance devices."
        actions={isAdmin && <Button onClick={() => setEditing('new')}><UserPlus size={16} /> Add person</Button>}
      />
      <Card
        pad={false}
        title={
          <div className="row" style={{ position: 'relative' }}>
            <Search size={14} style={{ position: 'absolute', left: 9 }} className="faint" />
            <input className="input input-sm" style={{ paddingLeft: 28, width: 240 }} placeholder="Name, email, number, department" value={q} onChange={e => setQ(e.target.value)} />
          </div>
        }
        actions={
          <div className="segmented">
            {(['', 'ACTIVE', 'PENDING', 'SUSPENDED'] as const).map(s => (
              <button key={s || 'all'} className={status === s ? 'on' : ''} onClick={() => setParams(s ? { status: s } : {})}>
                {s ? s.charAt(0) + s.slice(1).toLowerCase() : 'All'}
              </button>
            ))}
          </div>
        }
      >
        {error && <ErrorBox message={error} onRetry={reload} />}
        {loading && !data ? (
          <Loading />
        ) : !data?.length ? (
          <Empty title="No people found" />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr><th>Person</th><th>Role</th><th>Status</th><th>Office</th><th>Device</th><th>Last sign-in</th>{isAdmin && <th />}</tr>
              </thead>
              <tbody>
                {data.map(u => (
                  <tr key={u.id}>
                    <td>
                      <div className="cell-user">
                        <Avatar name={u.fullName} />
                        <div>
                          <div>{u.fullName}</div>
                          <div className="sub">{u.employeeCode} · {u.email}{u.department ? ` · ${u.department}` : ''}</div>
                        </div>
                      </div>
                    </td>
                    <td><RoleBadge role={u.role} /></td>
                    <td><AccountBadge status={u.status} /></td>
                    <td className="muted">{u.assignedLocationName ?? 'Any office'}</td>
                    <td>{u.deviceBound ? <Badge tone="success">Registered</Badge> : <Badge tone="neutral">None</Badge>}</td>
                    <td className="small faint nowrap">{fmtDateTime(u.lastLoginAt)}</td>
                    {isAdmin && (
                      <td className="right nowrap">
                        <div className="row" style={{ justifyContent: 'flex-end', gap: 4 }}>
                          {u.status === 'PENDING' && (
                            <Button variant="success" size="sm" onClick={() => act(u, 'approve', `${u.fullName} can now sign in`)}><Check size={14} /> Approve</Button>
                          )}
                          {u.deviceBound && (
                            <Button variant="ghost" size="sm" title="Reset registered device" onClick={() => act(u, 'reset-device', 'Device reset. The next phone they check in with will be registered.', `Reset ${u.fullName}'s attendance device? Their next check-in will register a new phone.`)}>
                              <Smartphone size={14} />
                            </Button>
                          )}
                          <Button variant="ghost" size="sm" title="Set a new password" onClick={() => setPwUser(u)}><KeyRound size={14} /></Button>
                          <Button variant="ghost" size="sm" title="Edit" onClick={() => setEditing(u)}><Pencil size={14} /></Button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      {editing && (
        <UserForm
          user={editing === 'new' ? null : editing}
          offices={offices.data ?? []}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); reload() }}
        />
      )}
      {pwUser && <ResetPassword user={pwUser} onClose={() => setPwUser(null)} />}
    </>
  )
}

function UserForm({ user, offices, onClose, onSaved }: { user: User | null; offices: Office[]; onClose: () => void; onSaved: () => void }) {
  const { showToast } = useToast()
  const [f, setF] = useState({
    fullName: user?.fullName ?? '',
    email: user?.email ?? '',
    employeeCode: user?.employeeCode ?? '',
    phone: user?.phone ?? '',
    department: user?.department ?? '',
    jobTitle: user?.jobTitle ?? '',
    role: (user?.role ?? 'EMPLOYEE') as Role,
    status: (user?.status ?? 'ACTIVE') as AccountStatus,
    assignedLocationId: user?.assignedLocationId ?? '',
    password: '',
  })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value })

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!user && !PASSWORD_RE.test(f.password)) {
      setErrors({ password: 'At least 8 characters, with a letter and a number' })
      return
    }
    setBusy(true)
    setErr(null)
    setErrors({})
    const common = {
      fullName: f.fullName.trim(),
      employeeCode: f.employeeCode.trim(),
      phone: f.phone.trim() || null,
      department: f.department.trim() || null,
      jobTitle: f.jobTitle.trim() || null,
      role: f.role,
      assignedLocationId: f.assignedLocationId || null,
    }
    try {
      if (user) await api.put(`/admin/users/${user.id}`, { ...common, status: f.status })
      else await api.post('/admin/users', { ...common, email: f.email.trim(), password: f.password })
      showToast(user ? 'Changes saved' : `${common.fullName} added`, 'success')
      onSaved()
    } catch (e) {
      if (e instanceof ApiError) setErrors(e.fields)
      setErr(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open
      wide
      title={user ? `Edit ${user.fullName}` : 'Add person'}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" form="user-form" loading={busy}>{user ? 'Save' : 'Add person'}</Button>
        </>
      }
    >
      <form id="user-form" className="form-grid" onSubmit={submit}>
        {err && <div className="alert alert-danger span-2">{err}</div>}
        <Field label="Full name" error={errors.fullName}><input className="input" value={f.fullName} onChange={set('fullName')} required /></Field>
        <Field label="Email" error={errors.email} hint={user ? 'Email cannot be changed' : undefined}>
          <input className="input" type="email" value={f.email} onChange={set('email')} disabled={!!user} required />
        </Field>
        <Field label="Employee number" error={errors.employeeCode}><input className="input" value={f.employeeCode} onChange={set('employeeCode')} required /></Field>
        <Field label="Phone" error={errors.phone}><input className="input" type="tel" value={f.phone} onChange={set('phone')} /></Field>
        <Field label="Department" error={errors.department}><input className="input" value={f.department} onChange={set('department')} /></Field>
        <Field label="Job title" error={errors.jobTitle}><input className="input" value={f.jobTitle} onChange={set('jobTitle')} /></Field>
        <Field label="Role" error={errors.role} hint="Managers see the dashboard and approve leave; admins can change everything.">
          <select className="select" value={f.role} onChange={set('role')}>
            <option value="EMPLOYEE">Employee</option>
            <option value="MANAGER">Manager</option>
            <option value="ADMIN">Admin</option>
          </select>
        </Field>
        <Field label="Office" error={errors.assignedLocationId} hint="Where this person may check in.">
          <select className="select" value={f.assignedLocationId} onChange={set('assignedLocationId')}>
            <option value="">Any active office</option>
            {offices.map(o => <option key={o.id} value={o.id}>{o.name}{o.active ? '' : ' (inactive)'}</option>)}
          </select>
        </Field>
        {user ? (
          <Field label="Account status" error={errors.status}>
            <select className="select" value={f.status} onChange={set('status')}>
              <option value="ACTIVE">Active</option>
              <option value="PENDING">Pending</option>
              <option value="SUSPENDED">Suspended (cannot sign in)</option>
            </select>
          </Field>
        ) : (
          <Field label="Initial password" error={errors.password} hint="Share it privately; they can change it in their profile.">
            <input className="input" type="text" autoComplete="off" value={f.password} onChange={set('password')} required />
          </Field>
        )}
      </form>
    </Modal>
  )
}

function ResetPassword({ user, onClose }: { user: User; onClose: () => void }) {
  const { showToast } = useToast()
  const [pw, setPw] = useState('')
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  async function submit() {
    if (!PASSWORD_RE.test(pw)) return setErr('At least 8 characters, with a letter and a number')
    setBusy(true)
    try {
      await api.post(`/admin/users/${user.id}/reset-password`, { newPassword: pw })
      showToast(`Password changed for ${user.fullName}`, 'success')
      onClose()
    } catch (e) {
      setErr(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal
      open
      title={`New password for ${user.fullName}`}
      onClose={onClose}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={busy} onClick={submit}>Set password</Button></>}
    >
      <Field label="New password" error={err ?? undefined}>
        <input className="input" type="text" autoComplete="off" value={pw} onChange={e => setPw(e.target.value)} autoFocus />
      </Field>
    </Modal>
  )
}
