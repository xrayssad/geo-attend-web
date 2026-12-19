import { FormEvent, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { api, errorMessage } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { fmtDay, isoDate } from './util'
import type { Holiday } from '@/lib/types'
import { useAsync } from '@/lib/useAsync'
import { Button, Card, Empty, ErrorBox, Field, Loading, PageHeader } from '@/shared/ui/kit'
import { useToast } from '@/shared/ui/Toast'

export function HolidaysPage() {
  const { isAdmin } = useAuth()
  const { showToast } = useToast()
  const { data, error, loading, reload } = useAsync(() => api.get<Holiday[]>('/holidays'), [])
  const [date, setDate] = useState('')
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const today = isoDate(new Date())

  async function add(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    try {
      await api.post('/admin/holidays', { date, name: name.trim() })
      showToast('Holiday added', 'success')
      setDate('')
      setName('')
      reload()
    } catch (e) {
      showToast(errorMessage(e), 'error')
    } finally {
      setBusy(false)
    }
  }

  async function remove(h: Holiday) {
    if (!window.confirm(`Remove ${h.name}?`)) return
    try {
      await api.del(`/admin/holidays/${h.id}`)
      reload()
    } catch (e) {
      showToast(errorMessage(e), 'error')
    }
  }

  const list = [...(data ?? [])].sort((a, b) => a.date.localeCompare(b.date))
  const upcoming = list.filter(h => h.date >= today)
  const past = list.filter(h => h.date < today).reverse()

  const table = (rows: Holiday[]) => (
    <table className="table">
      <tbody>
        {rows.map(h => (
          <tr key={h.id}>
            <td className="nowrap mono">{fmtDay(h.date)} {h.date.slice(0, 4)}</td>
            <td>{h.name}</td>
            {isAdmin && <td className="right"><Button variant="ghost" size="sm" onClick={() => remove(h)} aria-label="Remove"><Trash2 size={14} /></Button></td>}
          </tr>
        ))}
      </tbody>
    </table>
  )

  return (
    <>
      <PageHeader title="Public holidays" subtitle="Nobody is expected at work or marked absent on these days." />
      <div className="stack">
        {isAdmin && (
          <Card>
            <form className="row-wrap" style={{ alignItems: 'flex-end', gap: 12 }} onSubmit={add}>
              <Field label="Date"><input className="input" type="date" value={date} onChange={e => setDate(e.target.value)} required /></Field>
              <Field label="Name" className="spacer"><input className="input" placeholder="e.g. Union Day" value={name} maxLength={100} onChange={e => setName(e.target.value)} required /></Field>
              <Button type="submit" loading={busy}><Plus size={15} /> Add</Button>
            </form>
          </Card>
        )}
        {error && <ErrorBox message={error} onRetry={reload} />}
        {loading && !data ? <Loading /> : (
          <div className="grid-2">
            <Card title="Upcoming" pad={false}>{upcoming.length ? table(upcoming) : <Empty title="None scheduled" />}</Card>
            <Card title="Past" pad={false}>{past.length ? table(past) : <Empty title="None yet" />}</Card>
          </div>
        )}
      </div>
    </>
  )
}
