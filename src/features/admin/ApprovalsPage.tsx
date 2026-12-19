import { useState } from 'react'
import { Check, X } from 'lucide-react'
import { api, errorMessage } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { fmtDate, fmtDateTime, titleCase } from './util'
import type { Leave, LeaveStatus } from '@/lib/types'
import { useAsync } from '@/lib/useAsync'
import { Button, Card, Empty, ErrorBox, Field, Loading, Modal, PageHeader } from '@/shared/ui/kit'
import { LeaveBadge } from '@/shared/ui/status'
import { useToast } from '@/shared/ui/Toast'

const TABS: (LeaveStatus | '')[] = ['PENDING', 'APPROVED', 'REJECTED', '']

export function ApprovalsPage() {
  const { user } = useAuth()
  const { showToast } = useToast()
  const [status, setStatus] = useState<LeaveStatus | ''>('PENDING')
  const { data, error, loading, reload } = useAsync(() => api.get<Leave[]>('/admin/leaves', { status }), [status])
  const [review, setReview] = useState<{ leave: Leave; approve: boolean } | null>(null)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit() {
    if (!review) return
    setBusy(true)
    try {
      await api.post(`/admin/leaves/${review.leave.id}/review`, { approve: review.approve, note: note.trim() || undefined })
      showToast(`Leave ${review.approve ? 'approved' : 'rejected'} for ${review.leave.userFullName}`, 'success')
      setReview(null)
      setNote('')
      reload()
    } catch (e) {
      showToast(errorMessage(e), 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <PageHeader
        title="Leave approvals"
        subtitle="Approved leave days are excluded from absence counts automatically."
        actions={
          <div className="segmented">
            {TABS.map(t => (
              <button key={t || 'all'} className={status === t ? 'on' : ''} onClick={() => setStatus(t)}>{t ? titleCase(t) : 'All'}</button>
            ))}
          </div>
        }
      />
      {error && <ErrorBox message={error} onRetry={reload} />}
      <Card pad={false}>
        {loading && !data ? (
          <Loading />
        ) : !data?.length ? (
          <Empty title={status === 'PENDING' ? 'Nothing waiting for review' : 'No requests'} />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr><th>Employee</th><th>Type</th><th>Dates</th><th>Days</th><th>Reason</th><th>Status</th><th>Requested</th><th /></tr>
              </thead>
              <tbody>
                {data.map(l => (
                  <tr key={l.id}>
                    <td>
                      <div>{l.userFullName}</div>
                      <div className="small faint">{l.department ?? ''}</div>
                    </td>
                    <td>{titleCase(l.type)}</td>
                    <td className="nowrap">{fmtDate(l.startDate)}{l.endDate !== l.startDate && ` – ${fmtDate(l.endDate)}`}</td>
                    <td className="mono">{l.days}</td>
                    <td className="muted" style={{ maxWidth: 260 }}>{l.reason || '—'}</td>
                    <td>
                      <LeaveBadge status={l.status} />
                      {l.reviewedByName && <div className="small faint">by {l.reviewedByName}</div>}
                    </td>
                    <td className="small faint nowrap">{fmtDateTime(l.createdAt)}</td>
                    <td className="right nowrap">
                      {l.status === 'PENDING' && l.userId !== user?.id && (
                        <div className="row" style={{ justifyContent: 'flex-end' }}>
                          <Button variant="success" size="sm" onClick={() => setReview({ leave: l, approve: true })}><Check size={14} /> Approve</Button>
                          <Button variant="danger" size="sm" onClick={() => setReview({ leave: l, approve: false })}><X size={14} /> Reject</Button>
                        </div>
                      )}
                      {l.status === 'PENDING' && l.userId === user?.id && <span className="small faint">Your own request</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <Modal
        open={!!review}
        title={review?.approve ? 'Approve leave' : 'Reject leave'}
        onClose={() => setReview(null)}
        footer={
          <>
            <Button variant="ghost" onClick={() => setReview(null)}>Cancel</Button>
            <Button variant={review?.approve ? 'success' : 'danger'} loading={busy} onClick={submit}>{review?.approve ? 'Approve' : 'Reject'}</Button>
          </>
        }
      >
        {review && (
          <div className="stack">
            <p>
              <strong>{review.leave.userFullName}</strong>: {titleCase(review.leave.type).toLowerCase()} leave, {fmtDate(review.leave.startDate)} – {fmtDate(review.leave.endDate)} ({review.leave.days} day{review.leave.days > 1 ? 's' : ''}).
            </p>
            <Field label={review.approve ? 'Note (optional)' : 'Reason for rejecting'}>
              <textarea className="textarea" value={note} maxLength={500} onChange={e => setNote(e.target.value)} autoFocus />
            </Field>
          </div>
        )}
      </Modal>
    </>
  )
}
