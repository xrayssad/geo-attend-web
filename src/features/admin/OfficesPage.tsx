import { FormEvent, useState } from 'react'
import { Clock, LocateFixed, MapPinned, Pencil, Plus, Trash2, Wifi } from 'lucide-react'
import { api, ApiError, errorMessage } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { bestFix } from '@/lib/geo'
import { fmtTime } from './util'
import { fmtDateTime } from '@/lib/format'
import { DAYS, type DayOfWeek, type Office } from '@/lib/types'
import { useAsync } from '@/lib/useAsync'
import { Badge, Button, Card, Empty, ErrorBox, Field, Loading, Modal, PageHeader } from '@/shared/ui/kit'
import { GeoMap } from '@/shared/ui/GeoMap'
import { useToast } from '@/shared/ui/Toast'

const short = (d: DayOfWeek) => d.charAt(0) + d.slice(1, 3).toLowerCase()

export function OfficesPage() {
  // admins and managers both place and maintain offices
  const { isStaff: canManage } = useAuth()
  const { showToast } = useToast()
  const { data, error, loading, reload } = useAsync(() => api.get<Office[]>('/admin/locations'), [])
  const [editing, setEditing] = useState<Office | 'new' | null>(null)
  const [focus, setFocus] = useState<string | null>(null)

  async function remove(o: Office) {
    if (!window.confirm(`Delete ${o.name}? If it has attendance history it will be deactivated instead.`)) return
    try {
      const r = await api.del<{ message: string }>(`/admin/locations/${o.id}`)
      showToast(r.message, 'success')
      reload()
    } catch (e) {
      showToast(errorMessage(e), 'error')
    }
  }

  const offices = data ?? []
  const shown = focus ? offices.filter(o => o.id === focus) : offices

  return (
    <>
      <PageHeader
        title="Offices"
        subtitle="Each office is a circle on the map. Check-ins are accepted only inside it."
        actions={canManage && <Button onClick={() => setEditing('new')}><Plus size={16} /> Add office</Button>}
      />
      {error && <ErrorBox message={error} onRetry={reload} />}
      {loading && !data ? (
        <Loading />
      ) : (
        <div className="stack">
          <Card pad={false}>
            <div style={{ padding: 12 }}>
              <GeoMap offices={shown} className="tall" />
            </div>
          </Card>
          {offices.length === 0 ? (
            <Card><Empty icon={<MapPinned size={28} />} title="No offices yet">Add your first office so employees can check in.</Empty></Card>
          ) : (
            <div className="grid-2">
              {offices.map(o => (
                <Card
                  key={o.id}
                  title={<>{o.name} {!o.active && <Badge tone="neutral">Inactive</Badge>}</>}
                  actions={
                    <>
                      <Button variant="ghost" size="sm" onClick={() => setFocus(focus === o.id ? null : o.id)}>{focus === o.id ? 'Show all' : 'Show on map'}</Button>
                      {canManage && <Button variant="ghost" size="sm" onClick={() => setEditing(o)} aria-label="Edit"><Pencil size={14} /></Button>}
                      {canManage && <Button variant="ghost" size="sm" onClick={() => remove(o)} aria-label="Delete"><Trash2 size={14} /></Button>}
                    </>
                  }
                >
                  <dl className="kv">
                    <dt>Address</dt><dd style={{ fontFamily: 'inherit' }}>{o.address || '—'}</dd>
                    <dt>Centre</dt><dd>{o.latitude.toFixed(6)}, {o.longitude.toFixed(6)}</dd>
                    <dt>Radius</dt><dd>{Math.round(o.radius)} m</dd>
                    <dt><Clock size={12} /> Hours</dt><dd>{fmtTime(o.workStart)}–{fmtTime(o.workEnd)} · {o.graceMinutes} min grace</dd>
                    <dt>Days</dt><dd>{DAYS.filter(d => o.workDays.includes(d)).map(short).join(' ')}</dd>
                    <dt><Wifi size={12} /> Network</dt><dd>{o.allowedIps || 'Any'}</dd>
                    <dt>Check-out</dt><dd>{o.requireCheckoutInside ? 'Must be inside' : 'Anywhere'}</dd>
                    {o.updatedBy && (
                      <>
                        <dt>Last changed</dt>
                        <dd style={{ fontFamily: 'inherit' }}>{o.updatedBy}{o.updatedAt ? ` · ${fmtDateTime(o.updatedAt)}` : ''}</dd>
                      </>
                    )}
                  </dl>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}
      {editing && <OfficeForm office={editing === 'new' ? null : editing} others={offices} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload() }} />}
    </>
  )
}

function OfficeForm({ office, others, onClose, onSaved }: { office: Office | null; others: Office[]; onClose: () => void; onSaved: () => void }) {
  const { showToast } = useToast()
  const [f, setF] = useState({
    name: office?.name ?? '',
    address: office?.address ?? '',
    latitude: office?.latitude?.toString() ?? '',
    longitude: office?.longitude?.toString() ?? '',
    radius: office?.radius ?? 100,
    active: office?.active ?? true,
    workStart: office ? fmtTime(office.workStart) : '08:00',
    workEnd: office ? fmtTime(office.workEnd) : '17:00',
    graceMinutes: office?.graceMinutes ?? 15,
    workDays: office?.workDays ?? (['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY'] as DayOfWeek[]),
    allowedIps: office?.allowedIps ?? '',
    requireCheckoutInside: office?.requireCheckoutInside ?? false,
  })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [locating, setLocating] = useState(false)

  const lat = parseFloat(f.latitude)
  const lng = parseFloat(f.longitude)
  const hasPoint = Number.isFinite(lat) && Number.isFinite(lng)
  const preview: Office[] = [
    ...others.filter(o => o.id !== office?.id).map(o => ({ ...o, active: false })),
    ...(hasPoint ? [{ ...(office ?? ({} as Office)), id: office?.id ?? 'new', name: f.name || 'New office', latitude: lat, longitude: lng, radius: Number(f.radius) || 0, active: true } as Office] : []),
  ]

  async function useMyLocation() {
    setLocating(true)
    try {
      const fix = await bestFix({ goodEnough: 15, maxWaitMs: 15000 })
      setF(s => ({ ...s, latitude: fix.latitude.toFixed(6), longitude: fix.longitude.toFixed(6) }))
      showToast(`Location set (±${Math.round(fix.accuracy)} m)`, fix.accuracy > 50 ? 'warning' : 'success')
    } catch (e) {
      showToast(errorMessage(e), 'error')
    } finally {
      setLocating(false)
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!hasPoint) return setErrors({ latitude: 'Click the map or enter coordinates' })
    setBusy(true)
    setErr(null)
    setErrors({})
    const body = {
      ...f,
      name: f.name.trim(),
      address: f.address.trim() || null,
      latitude: lat,
      longitude: lng,
      radius: Number(f.radius),
      graceMinutes: Number(f.graceMinutes),
      allowedIps: f.allowedIps.trim() || null,
    }
    try {
      if (office) await api.put(`/admin/locations/${office.id}`, body)
      else await api.post('/admin/locations', body)
      showToast(office ? 'Office saved' : 'Office added', 'success')
      onSaved()
    } catch (e) {
      if (e instanceof ApiError) setErrors(e.fields)
      setErr(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  const toggleDay = (d: DayOfWeek) =>
    setF(s => ({ ...s, workDays: s.workDays.includes(d) ? s.workDays.filter(x => x !== d) : [...s.workDays, d] }))

  return (
    <Modal
      open
      wide
      title={office ? `Edit ${office.name}` : 'Add office'}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" form="office-form" loading={busy}>Save</Button>
        </>
      }
    >
      <form id="office-form" className="form-grid" onSubmit={submit}>
        {err && <div className="alert alert-danger span-2">{err}</div>}
        <Field label="Name" error={errors.name}><input className="input" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} required /></Field>
        <Field label="Address" error={errors.address}><input className="input" value={f.address} onChange={e => setF({ ...f, address: e.target.value })} /></Field>
        <div className="span-2 stack-sm">
          <div className="row">
            <span className="field-label">Location: click the map to place the office centre</span>
            <span className="spacer" />
            <Button variant="secondary" size="sm" onClick={useMyLocation} loading={locating}>{!locating && <LocateFixed size={14} />} Use my location</Button>
          </div>
          <GeoMap
            offices={preview}
            highlightOfficeId={office?.id ?? 'new'}
            className="short"
            fitKey={hasPoint ? `${office?.id ?? 'new'}` : 'none'}
            onMapClick={(la, ln) => setF(s => ({ ...s, latitude: la.toFixed(6), longitude: ln.toFixed(6) }))}
          />
        </div>
        <Field label="Latitude" error={errors.latitude}><input className="input mono" inputMode="decimal" value={f.latitude} onChange={e => setF({ ...f, latitude: e.target.value })} /></Field>
        <Field label="Longitude" error={errors.longitude}><input className="input mono" inputMode="decimal" value={f.longitude} onChange={e => setF({ ...f, longitude: e.target.value })} /></Field>
        <Field label={`Radius: ${f.radius} m`} error={errors.radius} hint="Indoor GPS is often off by 20–50 m. 80–150 m suits most buildings." className="span-2">
          <input type="range" min={10} max={1000} step={5} value={f.radius} onChange={e => setF({ ...f, radius: Number(e.target.value) })} style={{ accentColor: 'var(--color-accent-deep)' }} />
        </Field>
        <Field label="Work starts" error={errors.workStart}><input className="input" type="time" value={f.workStart} onChange={e => setF({ ...f, workStart: e.target.value })} required /></Field>
        <Field label="Work ends" error={errors.workEnd}><input className="input" type="time" value={f.workEnd} onChange={e => setF({ ...f, workEnd: e.target.value })} required /></Field>
        <Field label="Grace period (minutes)" error={errors.graceMinutes} hint="Arrivals within this many minutes of the start are on time.">
          <input className="input" type="number" min={0} max={240} value={f.graceMinutes} onChange={e => setF({ ...f, graceMinutes: Number(e.target.value) })} />
        </Field>
        <Field label="Working days" error={errors.workDays}>
          <div className="day-picker">
            {DAYS.map(d => (
              <button type="button" key={d} className={f.workDays.includes(d) ? 'on' : ''} onClick={() => toggleDay(d)}>{short(d)}</button>
            ))}
          </div>
        </Field>
        <Field label="Office network IPs (optional)" error={errors.allowedIps} hint="Comma-separated IPs or CIDR ranges, e.g. 41.59.10.0/24. Leave empty to allow any network." className="span-2">
          <input className="input mono" value={f.allowedIps} onChange={e => setF({ ...f, allowedIps: e.target.value })} />
        </Field>
        <label className="check"><input type="checkbox" checked={f.requireCheckoutInside} onChange={e => setF({ ...f, requireCheckoutInside: e.target.checked })} /> Check-out must also be inside the area</label>
        <label className="check"><input type="checkbox" checked={f.active} onChange={e => setF({ ...f, active: e.target.checked })} /> Active</label>
      </form>
    </Modal>
  )
}
