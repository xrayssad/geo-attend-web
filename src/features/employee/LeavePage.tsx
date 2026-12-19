import { FormEvent, useState } from 'react'
import { CalendarPlus, X } from 'lucide-react'
import { api, ApiError, errorMessage } from '@/lib/api'
import { fmtDate, isoDate, titleCase } from '@/lib/format'
import { LEAVE_TYPES, type Leave, type LeaveType } from '@/lib/types'
import { useAsync } from '@/lib/useAsync'
import { Button, Card, Empty, ErrorBox, Field, Loading, Modal, PageHeader } from '@/shared/ui/kit'
import { LeaveBadge } from '@/shared/ui/status'
import { useToast } from '@/shared/ui/Toast'

export function LeavePage() {
  const { showToast } = useToast()
  const { data, error, loading, reload } = useAsync(() => api.get<Leave[]>('/leaves'), [])
  const [open, setOpen] = useState(false)

  async function cancel(l: Leave) {
    if (!window.confirm(`Cancel your ${titleCase(l.type).toLowerCase()} leave request for ${fmtDate(l.startDate)}?`)) return
    try {
      await api.post(`/leaves/${l.id}/cancel`)
      showToast('Leave request cancelled', 'success')
      reload()
    } catch (e) {
      showToast(errorMessage(e), 'error')
    }
  }

  const approvedDays = (data ?? [])
    .filter(l => l.status === 'APPROVED' && l.startDate.slice(0, 4) === isoDate(new Date()).slice(0, 4))
    .reduce((n, l) => n + l.days, 0)

  return (
    <>
      <PageHeader
        title="Leave"
        subtitle={`${approvedDays} day${approvedDays === 1 ? '' : 's'} of approved leave this year. Approved leave days are not counted as absent.`}
        actions={
          <Button onClick={() => setOpen(true)}>
            <CalendarPlus size={16} /> Request leave
          </Button>
        }
      />
      {error && <ErrorBox message={error} onRetry={reload} />}
      <Card pad={false}>
        {loading && !data ? (
          <Loading />
        ) : !data?.length ? (
          <Empty title="No leave requests yet">Requests you make appear here with their approval status.</Empty>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr><th>Type</th><th>Dates</th><th>Days</th><th>Reason</th><th>Status</th><th>Reviewer</th><th /></tr>
              </thead>
              <tbody>
                {data.map(l => (
                  <tr key={l.id}>
                    <td>{titleCase(l.type)}</td>
                    <td className="nowrap">{fmtDate(l.startDate)}{l.endDate !== l.startDate && ` – ${fmtDate(l.endDate)}`}</td>
                    <td className="mono">{l.days}</td>
                    <td className="muted" style={{ maxWidth: 260 }}>{l.reason || '—'}</td>
                    <td><LeaveBadge status={l.status} /></td>
                    <td className="small">
                      {l.reviewedByName ?? '—'}
                      {l.reviewNote && <div className="faint">“{l.reviewNote}”</div>}
                    </td>
                    <td className="right">
                      {l.status === 'PENDING' && (
                        <Button variant="ghost" size="sm" onClick={() => cancel(l)}>
                          <X size={14} /> Cancel
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <LeaveForm open={open} onClose={() => setOpen(false)} onSaved={() => { setOpen(false); reload() }} />
    </>
  )
}

function LeaveForm({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved: () => void }) {
  const { showToast } = useToast()
  const today = isoDate(new Date())
  const [type, setType] = useState<LeaveType>('ANNUAL')
  const [startDate, setStart] = useState(today)
  const [endDate, setEnd] = useState(today)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [fields, setFields] = useState<Record<string, string>>({})

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setErr(null)
    setFields({})
    try {
      await api.post('/leaves', { type, startDate, endDate, reason: reason.trim() || undefined })
      showToast('Leave request sent for approval', 'success')
      setReason('')
      onSaved()
    } catch (e) {
      if (e instanceof ApiError) setFields(e.fields)
      setErr(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open={open}
      title="Request leave"
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" form="leave-form" loading={busy}>Send request</Button>
        </>
      }
    >
      <form id="leave-form" className="form-grid" onSubmit={submit}>
        {err && <div className="alert alert-danger span-2">{err}</div>}
        <Field label="Type" error={fields.type} className="span-2">
          <select className="select" value={type} onChange={e => setType(e.target.value as LeaveType)}>
            {LEAVE_TYPES.map(t => <option key={t} value={t}>{titleCase(t)}</option>)}
          </select>
        </Field>
        <Field label="From" error={fields.startDate}>
          <input className="input" type="date" value={startDate} onChange={e => { setStart(e.target.value); if (e.target.value > endDate) setEnd(e.target.value) }} required />
        </Field>
        <Field label="To" error={fields.endDate}>
          <input className="input" type="date" value={endDate} min={startDate} onChange={e => setEnd(e.target.value)} required />
        </Field>
        <Field label="Reason" error={fields.reason} className="span-2">
          <textarea className="textarea" value={reason} maxLength={1000} onChange={e => setReason(e.target.value)} />
        </Field>
      </form>
    </Modal>
  )
}
