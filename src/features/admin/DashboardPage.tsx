import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, RefreshCw, Search } from 'lucide-react'
import { api } from '@/lib/api'
import { fmtDate, fmtTime, formatDistanceSafe } from './util'
import type { BoardState, Dashboard } from '@/lib/types'
import { useAsync } from '@/lib/useAsync'
import { Button, Card, Empty, ErrorBox, Loading, PageHeader, Stat } from '@/shared/ui/kit'
import { BoardBadge, STATUS_COLORS } from '@/shared/ui/status'
import { TrendChart } from '@/shared/ui/TrendChart'
import { GeoMap, MapPin } from '@/shared/ui/GeoMap'

const FILTERS: { key: 'ALL' | BoardState | 'LATE'; label: string }[] = [
  { key: 'ALL', label: 'All' },
  { key: 'IN', label: 'In' },
  { key: 'LATE', label: 'Late' },
  { key: 'NOT_IN', label: 'Not in' },
  { key: 'OUT', label: 'Out' },
  { key: 'ON_LEAVE', label: 'Leave' },
]

export function DashboardPage() {
  const { data, error, loading, reload } = useAsync(() => api.get<Dashboard>('/admin/dashboard'), [])
  const [filter, setFilter] = useState<(typeof FILTERS)[number]['key']>('ALL')
  const [q, setQ] = useState('')

  // Live: refresh every 30 s while the tab is visible.
  useEffect(() => {
    const t = setInterval(() => document.visibilityState === 'visible' && reload(), 30000)
    return () => clearInterval(t)
  }, [reload])

  const board = useMemo(() => {
    const term = q.trim().toLowerCase()
    return (data?.board ?? [])
      .filter(b => (filter === 'ALL' ? b.state !== 'OFF' : filter === 'LATE' ? b.late : b.state === filter))
      .filter(b => !term || `${b.fullName} ${b.employeeCode} ${b.department ?? ''}`.toLowerCase().includes(term))
  }, [data, filter, q])

  const pins: MapPin[] = useMemo(
    () =>
      (data?.board ?? [])
        .filter(b => b.checkInLat != null && b.checkInLng != null)
        .map(b => ({
          id: b.userId,
          lat: b.checkInLat!,
          lng: b.checkInLng!,
          color: b.late ? STATUS_COLORS.late : STATUS_COLORS.present,
          label: b.fullName,
          detail: `In ${fmtTime(b.checkInTime)}${b.late ? ` · ${b.lateMinutes} min late` : ''}${b.distance != null ? ` · ${formatDistanceSafe(b.distance)} from centre` : ''}`,
        })),
    [data],
  )

  if (loading && !data) return <Loading />
  if (error && !data) return <ErrorBox message={error} onRetry={reload} />
  if (!data) return null

  const pct = data.expectedToday ? Math.round((data.checkedIn / data.expectedToday) * 100) : 0

  return (
    <>
      <PageHeader
        title="Live dashboard"
        subtitle={`${fmtDate(data.date)} · updates every 30 seconds`}
        actions={
          <Button variant="ghost" size="sm" onClick={reload} loading={loading}>
            {!loading && <RefreshCw size={14} />} Refresh
          </Button>
        }
      />
      <div className="stack">
        {(data.pendingLeaves > 0 || data.pendingAccounts > 0 || data.rejectedAttemptsToday > 0) && (
          <div className="row-wrap">
            {data.pendingAccounts > 0 && (
              <Link to="/app/people?status=PENDING" className="alert alert-warning" style={{ flex: '1 1 220px' }}>
                <AlertTriangle size={16} /> {data.pendingAccounts} account{data.pendingAccounts > 1 ? 's' : ''} waiting for approval
              </Link>
            )}
            {data.pendingLeaves > 0 && (
              <Link to="/app/approvals" className="alert alert-info" style={{ flex: '1 1 220px' }}>
                {data.pendingLeaves} leave request{data.pendingLeaves > 1 ? 's' : ''} to review
              </Link>
            )}
            {data.rejectedAttemptsToday > 0 && (
              <Link to="/app/security" className="alert alert-danger" style={{ flex: '1 1 220px' }}>
                {data.rejectedAttemptsToday} refused check-in attempt{data.rejectedAttemptsToday > 1 ? 's' : ''} today
              </Link>
            )}
          </div>
        )}

        <div className="stats">
          <Stat
            label="Checked in"
            value={data.expectedToday ? `${data.checkedIn}/${data.expectedToday}` : data.checkedIn}
            sub={data.expectedToday ? <div className="meter"><span style={{ width: `${Math.min(100, pct)}%` }} /></div> : 'Nobody is expected today'}
            tone="accent"
          />
          <Stat label="In office now" value={data.currentlyIn} tone="success" />
          <Stat label="Late" value={data.late} tone="warning" />
          <Stat label="Not in yet" value={data.notYetIn} tone="danger" />
          <Stat label="On leave" value={data.onLeave} tone="info" />
        </div>

        <div className="grid-2">
          <Card title="Last 14 days">
            {data.trend.length ? <TrendChart data={data.trend} /> : <Empty title="No history yet" />}
          </Card>
          <Card title="Where people checked in today">
            <GeoMap offices={data.offices.filter(o => o.active)} pins={pins} className="short" />
          </Card>
        </div>

        <Card
          title="Today’s board"
          pad={false}
          actions={
            <>
              <div className="row" style={{ position: 'relative' }}>
                <Search size={14} style={{ position: 'absolute', left: 9 }} className="faint" />
                <input className="input input-sm" style={{ paddingLeft: 28 }} placeholder="Search" value={q} onChange={e => setQ(e.target.value)} />
              </div>
              <div className="segmented">
                {FILTERS.map(f => (
                  <button key={f.key} className={filter === f.key ? 'on' : ''} onClick={() => setFilter(f.key)}>{f.label}</button>
                ))}
              </div>
            </>
          }
        >
          {board.length === 0 ? (
            <Empty title="Nobody matches" />
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr><th>Employee</th><th>Status</th><th>Office</th><th>In</th><th>Out</th><th className="right">Distance</th></tr>
                </thead>
                <tbody>
                  {board.map(b => (
                    <tr key={b.userId}>
                      <td>
                        <div className="cell-user">
                          <div>
                            <div>{b.fullName}</div>
                            <div className="sub">{b.employeeCode}{b.department ? ` · ${b.department}` : ''}</div>
                          </div>
                        </div>
                      </td>
                      <td>
                        <div className="row">
                          <BoardBadge state={b.state} />
                          {b.late && <span className="small text-warning">+{b.lateMinutes}m</span>}
                        </div>
                      </td>
                      <td className="muted">{b.locationName ?? '—'}</td>
                      <td className="mono">{fmtTime(b.checkInTime)}</td>
                      <td className="mono">{fmtTime(b.checkOutTime)}</td>
                      <td className="mono right">{b.distance != null ? formatDistanceSafe(b.distance) : '—'}</td>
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
