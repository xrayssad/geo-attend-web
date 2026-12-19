import { useMemo, useState } from 'react'
import { ShieldAlert } from 'lucide-react'
import { api } from '@/lib/api'
import { fmtDateTime, formatDistanceSafe, titleCase } from './util'
import type { Attempt, Office } from '@/lib/types'
import { useAsync } from '@/lib/useAsync'
import { Badge, Card, Empty, ErrorBox, Loading, PageHeader, Stat } from '@/shared/ui/kit'
import { REASON_LABELS } from '@/shared/ui/status'
import { GeoMap, MapPin } from '@/shared/ui/GeoMap'

export function SecurityPage() {
  const [days, setDays] = useState(7)
  const [onlyFailed, setOnlyFailed] = useState(true)
  const { data, error, loading, reload } = useAsync(
    () => Promise.all([api.get<Attempt[]>('/admin/attempts', { days, onlyFailed }), api.get<Office[]>('/admin/locations')]),
    [days, onlyFailed],
  )
  const [attempts, offices] = data ?? [[], []]

  const byReason = useMemo(() => {
    const m = new Map<string, number>()
    attempts.filter(a => !a.success && a.reason).forEach(a => m.set(a.reason!, (m.get(a.reason!) ?? 0) + 1))
    return [...m.entries()].sort((a, b) => b[1] - a[1])
  }, [attempts])

  const pins: MapPin[] = attempts
    .filter(a => a.latitude != null && a.longitude != null)
    .map(a => ({
      id: a.id,
      lat: a.latitude!,
      lng: a.longitude!,
      color: a.success ? '#2ee59d' : '#ff6b6b',
      label: `${a.userFullName}: ${a.success ? 'accepted' : REASON_LABELS[a.reason ?? ''] ?? a.reason}`,
      detail: fmtDateTime(a.createdAt),
    }))

  const suspicious = attempts.filter(a => a.reason === 'IMPOSSIBLE_TRAVEL' || a.reason === 'DEVICE_MISMATCH').length

  return (
    <>
      <PageHeader
        title="Security log"
        subtitle="Every check-in and check-out attempt, with the reason it was refused."
        actions={
          <>
            <div className="segmented">
              {[1, 7, 30].map(n => <button key={n} className={days === n ? 'on' : ''} onClick={() => setDays(n)}>{n === 1 ? 'Today' : `${n} days`}</button>)}
            </div>
            <div className="segmented">
              <button className={onlyFailed ? 'on' : ''} onClick={() => setOnlyFailed(true)}>Refused</button>
              <button className={!onlyFailed ? 'on' : ''} onClick={() => setOnlyFailed(false)}>All</button>
            </div>
          </>
        }
      />
      {error && <ErrorBox message={error} onRetry={reload} />}
      {loading && !data ? <Loading /> : (
        <div className="stack">
          <div className="stats">
            <Stat label={onlyFailed ? 'Refused attempts' : 'Attempts'} value={attempts.length} tone="danger" />
            <Stat label="Possible spoofing / other device" value={suspicious} tone="warning" />
            {byReason.slice(0, 3).map(([r, n]) => <Stat key={r} label={REASON_LABELS[r] ?? titleCase(r)} value={n} />)}
          </div>
          <Card title="Where attempts were made" pad={false}>
            <div style={{ padding: 12 }}><GeoMap offices={offices.filter(o => o.active)} pins={pins} /></div>
          </Card>
          <Card pad={false}>
            {attempts.length === 0 ? (
              <Empty icon={<ShieldAlert size={28} />} title="Nothing to show">No {onlyFailed ? 'refused ' : ''}attempts in this period.</Empty>
            ) : (
              <div className="table-wrap" style={{ maxHeight: 560 }}>
                <table className="table">
                  <thead>
                    <tr><th>When</th><th>Employee</th><th>Action</th><th>Result</th><th className="right">Distance</th><th className="right">Accuracy</th><th>IP / device</th></tr>
                  </thead>
                  <tbody>
                    {attempts.map(a => (
                      <tr key={a.id}>
                        <td className="nowrap small">{fmtDateTime(a.createdAt)}</td>
                        <td>{a.userFullName}</td>
                        <td className="small">{a.type === 'CHECK_IN' ? 'Check in' : 'Check out'}</td>
                        <td style={{ maxWidth: 340 }}>
                          {a.success ? <Badge tone="success">Accepted</Badge> : <Badge tone="danger">{REASON_LABELS[a.reason ?? ''] ?? a.reason}</Badge>}
                          {!a.success && a.message && <div className="small faint">{a.message}</div>}
                        </td>
                        <td className="mono right">{formatDistanceSafe(a.distanceMeters)}{a.locationName && <div className="small faint">{a.locationName}</div>}</td>
                        <td className="mono right">{a.accuracy != null ? `±${Math.round(a.accuracy)} m` : '—'}</td>
                        <td className="small mono faint">{a.ipAddress ?? '—'}<div>{a.deviceId ? `${a.deviceId.slice(0, 8)}…` : ''}</div></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      )}
    </>
  )
}
