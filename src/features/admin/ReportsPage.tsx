import { useState } from 'react'
import { Download, Moon, Search } from 'lucide-react'
import { api, errorMessage } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { addDays, fmtDay, fmtMinutes, fmtTime, formatDistanceSafe, isoDate } from './util'
import type { Attendance, Office, User } from '@/lib/types'
import { useAsync } from '@/lib/useAsync'
import { Button, Card, Empty, ErrorBox, Field, Loading, PageHeader, Stat } from '@/shared/ui/kit'
import { AttendanceBadge } from '@/shared/ui/status'
import { useToast } from '@/shared/ui/Toast'

export function ReportsPage() {
  const { isAdmin } = useAuth()
  const { showToast } = useToast()
  const today = isoDate(new Date())
  const [filters, setFilters] = useState({ from: addDays(today, -29), to: today, userId: '', locationId: '' })
  const [applied, setApplied] = useState(filters)
  const [exporting, setExporting] = useState(false)

  const lookups = useAsync(() => Promise.all([api.get<User[]>('/admin/users'), api.get<Office[]>('/admin/locations')]), [])
  const { data, error, loading, reload } = useAsync(
    () => api.get<Attendance[]>('/admin/attendance', applied),
    [applied.from, applied.to, applied.userId, applied.locationId],
  )

  async function exportCsv() {
    setExporting(true)
    try {
      await api.download('/admin/attendance/export', applied, `attendance_${applied.from}_${applied.to}.csv`)
    } catch (e) {
      showToast(errorMessage(e), 'error')
    } finally {
      setExporting(false)
    }
  }

  async function closeDay() {
    const date = window.prompt('Re-run end-of-day processing (auto check-out and mark absentees) for which past date? (YYYY-MM-DD)', addDays(today, -1))
    if (!date) return
    try {
      const r = await api.post<{ autoCheckedOut: number; markedAbsent: number; markedOnLeave: number }>('/admin/attendance/close-day', undefined, { date })
      showToast(`${date}: ${r.autoCheckedOut} auto check-outs, ${r.markedAbsent} absent, ${r.markedOnLeave} on leave`, 'success', 6000)
      reload()
    } catch (e) {
      showToast(errorMessage(e), 'error')
    }
  }

  const rows = data ?? []
  const count = (s: string) => rows.filter(r => r.status === s).length
  const worked = rows.reduce((n, r) => n + (r.workedMinutes ?? 0), 0)
  const [users, offices] = lookups.data ?? [[], []]

  return (
    <>
      <PageHeader
        title="Reports"
        subtitle="Attendance records for any period, ready for payroll."
        actions={
          <>
            {isAdmin && (
              <Button variant="ghost" onClick={closeDay}><Moon size={15} /> Close a day</Button>
            )}
            <Button variant="secondary" onClick={exportCsv} loading={exporting}>
              {!exporting && <Download size={15} />} Export CSV
            </Button>
          </>
        }
      />
      <div className="stack">
        <Card>
          <form
            className="row-wrap"
            style={{ alignItems: 'flex-end', gap: 12 }}
            onSubmit={e => { e.preventDefault(); setApplied(filters) }}
          >
            <Field label="From"><input className="input" type="date" value={filters.from} max={filters.to} onChange={e => setFilters({ ...filters, from: e.target.value })} /></Field>
            <Field label="To"><input className="input" type="date" value={filters.to} min={filters.from} onChange={e => setFilters({ ...filters, to: e.target.value })} /></Field>
            <Field label="Employee">
              <select className="select" value={filters.userId} onChange={e => setFilters({ ...filters, userId: e.target.value })}>
                <option value="">Everyone</option>
                {users.map(u => <option key={u.id} value={u.id}>{u.fullName} ({u.employeeCode})</option>)}
              </select>
            </Field>
            <Field label="Office">
              <select className="select" value={filters.locationId} onChange={e => setFilters({ ...filters, locationId: e.target.value })}>
                <option value="">All offices</option>
                {offices.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
              </select>
            </Field>
            <Button type="submit"><Search size={15} /> Show</Button>
          </form>
        </Card>

        <div className="stats">
          <Stat label="Records" value={rows.length} tone="accent" />
          <Stat label="On time" value={count('PRESENT')} tone="success" />
          <Stat label="Late" value={count('LATE')} tone="warning" />
          <Stat label="Absent" value={count('ABSENT')} tone="danger" />
          <Stat label="On leave" value={count('ON_LEAVE')} tone="info" />
          <Stat label="Hours" value={fmtMinutes(worked)} />
        </div>

        {error && <ErrorBox message={error} onRetry={reload} />}
        <Card pad={false}>
          {loading && !data ? (
            <Loading />
          ) : rows.length === 0 ? (
            <Empty title="No records for these filters" />
          ) : (
            <div className="table-wrap" style={{ maxHeight: 600 }}>
              <table className="table">
                <thead>
                  <tr><th>Date</th><th>Employee</th><th>Status</th><th>Office</th><th>In</th><th>Out</th><th className="right">Worked</th><th className="right">Dist.</th><th>Note</th></tr>
                </thead>
                <tbody>
                  {rows.map(r => (
                    <tr key={r.id}>
                      <td className="nowrap">{fmtDay(r.workDate)}</td>
                      <td>
                        <div>{r.userFullName}</div>
                        <div className="small faint">{r.employeeCode}{r.department ? ` · ${r.department}` : ''}</div>
                      </td>
                      <td><AttendanceBadge status={r.status} />{r.lateMinutes > 0 && <span className="small text-warning"> +{r.lateMinutes}m</span>}</td>
                      <td className="muted">{r.locationName ?? '—'}</td>
                      <td className="mono">{fmtTime(r.checkInTime)}</td>
                      <td className="mono">{fmtTime(r.checkOutTime)}{r.autoCheckedOut && <span className="small faint"> auto</span>}</td>
                      <td className="mono right">{fmtMinutes(r.workedMinutes)}</td>
                      <td className="mono right">{formatDistanceSafe(r.checkInDistance)}</td>
                      <td className="small muted" style={{ maxWidth: 220 }}>{r.notes ?? ''}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </>
  )
}
