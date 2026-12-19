import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { api } from '@/lib/api'
import { fmtDay, fmtMinutes, fmtTime, isoDate, monthLabel, shiftMonth } from '@/lib/format'
import type { Attendance, Holiday, Summary } from '@/lib/types'
import { useAsync } from '@/lib/useAsync'
import { Button, Card, Empty, ErrorBox, Loading, PageHeader, Stat } from '@/shared/ui/kit'
import { AttendanceBadge, STATUS_COLORS } from '@/shared/ui/status'

const WEEK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

export function HistoryPage() {
  const thisMonth = isoDate(new Date()).slice(0, 7)
  const [month, setMonth] = useState(thisMonth)
  const from = `${month}-01`
  const lastDay = new Date(Date.UTC(+month.slice(0, 4), +month.slice(5, 7), 0)).getUTCDate()
  const to = `${month}-${String(lastDay).padStart(2, '0')}`

  const { data, error, loading, reload } = useAsync(
    () =>
      Promise.all([
        api.get<Summary>('/attendance/summary', { month }),
        api.get<Attendance[]>('/attendance/history', { from, to }),
        api.get<Holiday[]>('/holidays'),
      ]),
    [month],
  )

  const byDate = useMemo(() => new Map((data?.[1] ?? []).map(a => [a.workDate, a])), [data])
  const holidays = useMemo(() => new Map((data?.[2] ?? []).map(h => [h.date, h.name])), [data])

  const today = isoDate(new Date())
  const firstWeekday = (new Date(Date.UTC(+month.slice(0, 4), +month.slice(5, 7) - 1, 1)).getUTCDay() + 6) % 7
  const cells: (string | null)[] = [
    ...Array<null>(firstWeekday).fill(null),
    ...Array.from({ length: lastDay }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`),
  ]

  const [s, records] = data ?? [null, []]

  return (
    <>
      <PageHeader
        title="My attendance"
        subtitle="Your check-ins, lateness and hours for each month."
        actions={
          <div className="row">
            <Button variant="secondary" size="sm" onClick={() => setMonth(m => shiftMonth(m, -1))} aria-label="Previous month">
              <ChevronLeft size={16} />
            </Button>
            <strong style={{ minWidth: 90, textAlign: 'center' }}>{monthLabel(month)}</strong>
            <Button variant="secondary" size="sm" onClick={() => setMonth(m => shiftMonth(m, 1))} disabled={month >= thisMonth} aria-label="Next month">
              <ChevronRight size={16} />
            </Button>
          </div>
        }
      />
      {error && <ErrorBox message={error} onRetry={reload} />}
      {loading && !data ? (
        <Loading />
      ) : (
        s && (
          <div className="stack">
            <div className="stats">
              <Stat label="Attendance" value={`${s.attendanceRate}%`} sub={`${s.present + s.late} of ${s.workingDays} working days`} tone="accent" />
              <Stat label="Punctuality" value={`${s.punctualityRate}%`} sub={`${s.late} late arrival${s.late === 1 ? '' : 's'}`} tone="success" />
              <Stat label="Absent" value={s.absent} sub={`${s.onLeave} day${s.onLeave === 1 ? '' : 's'} on leave`} tone="danger" />
              <Stat label="Hours worked" value={fmtMinutes(s.totalWorkedMinutes)} sub={`Avg. arrival ${s.averageCheckIn ?? '—'}`} tone="info" />
              <Stat label="On-time streak" value={s.currentStreak} sub="working days in a row" tone="warning" />
            </div>

            <div className="grid-2">
              <Card title="Calendar">
                <div className="stack-sm">
                  <div className="cal">
                    {WEEK.map(d => (
                      <div key={d} className="cal-h">{d}</div>
                    ))}
                    {cells.map((d, i) => {
                      if (!d) return <div key={`b${i}`} className="cal-d blank" />
                      const a = byDate.get(d)
                      const h = holidays.get(d)
                      const cls = a ? a.status : h ? 'HOLIDAY' : ''
                      return (
                        <div key={d} className={`cal-d ${cls} ${d === today ? 'today' : ''}`} title={h ?? (a ? a.status : '')}>
                          <span className="n">{+d.slice(8)}</span>
                          <span className="t">{a?.checkInTime ? fmtTime(a.checkInTime) : h ? h : ''}</span>
                        </div>
                      )
                    })}
                  </div>
                  <div className="legend">
                    <span><i style={{ background: STATUS_COLORS.present }} />On time</span>
                    <span><i style={{ background: STATUS_COLORS.late }} />Late</span>
                    <span><i style={{ background: STATUS_COLORS.absent }} />Absent</span>
                    <span><i style={{ background: STATUS_COLORS.onLeave }} />Leave</span>
                  </div>
                </div>
              </Card>

              <Card title="Days" pad={false}>
                {records.length === 0 ? (
                  <Empty title="No records this month" />
                ) : (
                  <div className="table-wrap" style={{ maxHeight: 420 }}>
                    <table className="table">
                      <thead>
                        <tr><th>Day</th><th>Status</th><th>In</th><th>Out</th><th className="right">Worked</th></tr>
                      </thead>
                      <tbody>
                        {[...records].reverse().map(a => (
                          <tr key={a.id}>
                            <td className="nowrap">{fmtDay(a.workDate)}</td>
                            <td>
                              <AttendanceBadge status={a.status} />
                              {a.lateMinutes > 0 && <span className="small text-warning"> +{a.lateMinutes}m</span>}
                            </td>
                            <td className="mono">{fmtTime(a.checkInTime)}</td>
                            <td className="mono">
                              {fmtTime(a.checkOutTime)}
                              {a.autoCheckedOut && <span className="faint small" title="Checked out automatically"> auto</span>}
                            </td>
                            <td className="mono right">{fmtMinutes(a.workedMinutes)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </Card>
            </div>
          </div>
        )
      )}
    </>
  )
}
