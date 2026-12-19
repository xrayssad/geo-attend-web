import { FormEvent, useMemo, useState } from 'react'
import { CheckCircle2, Circle, Plus, Trash2 } from 'lucide-react'
import { api, errorMessage } from '@/lib/api'
import { addDays, fmtDay, fmtTime, isoDate } from '@/lib/format'
import type { Task } from '@/lib/types'
import { useAsync } from '@/lib/useAsync'
import { Button, Card, Empty, ErrorBox, Loading, PageHeader, Stat } from '@/shared/ui/kit'
import { useToast } from '@/shared/ui/Toast'

export function TasksPage() {
  const { showToast } = useToast()
  const [range, setRange] = useState(7)
  const today = isoDate(new Date())
  const from = addDays(today, -(range - 1))
  const { data, error, loading, reload, setData } = useAsync(() => api.get<Task[]>('/tasks', { from, to: today }), [range])
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)

  const grouped = useMemo(() => {
    const m = new Map<string, Task[]>()
    for (const t of [...(data ?? [])].sort((a, b) => (b.taskDate + b.createdAt).localeCompare(a.taskDate + a.createdAt))) {
      m.set(t.taskDate, [...(m.get(t.taskDate) ?? []), t])
    }
    return [...m.entries()]
  }, [data])

  async function add(e: FormEvent) {
    e.preventDefault()
    if (!text.trim()) return
    setBusy(true)
    try {
      const t = await api.post<Task>('/tasks', { content: text.trim() })
      setData(d => [t, ...(d ?? [])])
      setText('')
    } catch (e) {
      showToast(errorMessage(e), 'error')
    } finally {
      setBusy(false)
    }
  }

  async function toggle(t: Task) {
    try {
      const u = await api.post<Task>(`/tasks/${t.id}/toggle`)
      setData(d => (d ?? []).map(x => (x.id === u.id ? u : x)))
    } catch (e) {
      showToast(errorMessage(e), 'error')
    }
  }

  async function remove(t: Task) {
    if (!window.confirm('Delete this entry?')) return
    try {
      await api.del(`/tasks/${t.id}`)
      setData(d => (d ?? []).filter(x => x.id !== t.id))
    } catch (e) {
      showToast(errorMessage(e), 'error')
    }
  }

  const all = data ?? []
  const done = all.filter(t => t.status === 'COMPLETED').length

  return (
    <>
      <PageHeader
        title="Work log"
        subtitle="Record what you plan and what you finished each day."
        actions={
          <div className="segmented">
            {[7, 30].map(n => (
              <button key={n} className={range === n ? 'on' : ''} onClick={() => setRange(n)}>Last {n} days</button>
            ))}
          </div>
        }
      />
      <div className="stack">
        <div className="stats">
          <Stat label="Entries" value={all.length} tone="accent" />
          <Stat label="Completed" value={done} tone="success" />
          <Stat label="Open" value={all.length - done} tone="warning" />
        </div>
        <Card>
          <form className="row" onSubmit={add} style={{ alignItems: 'stretch' }}>
            <input className="input" placeholder="What are you working on today?" value={text} maxLength={2000} onChange={e => setText(e.target.value)} />
            <Button type="submit" loading={busy} disabled={!text.trim()}>
              <Plus size={16} /> Add
            </Button>
          </form>
          {error && <ErrorBox message={error} onRetry={reload} />}
          {loading && !data ? (
            <Loading />
          ) : grouped.length === 0 ? (
            <Empty title="Nothing logged yet" />
          ) : (
            grouped.map(([day, tasks]) => (
              <div key={day}>
                <div className="task-day">{day === today ? 'Today' : fmtDay(day)}</div>
                {tasks.map(t => (
                  <div key={t.id} className={`task ${t.status === 'COMPLETED' ? 'done' : ''}`}>
                    <button className="icon-btn" onClick={() => toggle(t)} aria-label={t.status === 'COMPLETED' ? 'Mark as open' : 'Mark as done'}>
                      {t.status === 'COMPLETED' ? <CheckCircle2 size={18} className="text-success" /> : <Circle size={18} />}
                    </button>
                    <p>{t.content}</p>
                    <span className="small faint mono">{fmtTime(t.createdAt)}</span>
                    <button className="icon-btn" onClick={() => remove(t)} aria-label="Delete">
                      <Trash2 size={15} />
                    </button>
                  </div>
                ))}
              </div>
            ))
          )}
        </Card>
      </div>
    </>
  )
}
