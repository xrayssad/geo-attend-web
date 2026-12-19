// The backend sends LocalDate / LocalDateTime strings already in the office time
// zone, so they are formatted from their parts and never shifted by the browser zone.

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

function parts(date: string) {
  const [y, m, d] = date.slice(0, 10).split('-').map(Number)
  return { y, m, d, wd: new Date(Date.UTC(y, m - 1, d)).getUTCDay() }
}

/** "Thu 18 Dec" */
export function fmtDay(date: string | null | undefined): string {
  if (!date) return '—'
  const p = parts(date)
  return `${WEEKDAYS[p.wd]} ${p.d} ${MONTHS[p.m - 1]}`
}

/** "18 Dec 2026" */
export function fmtDate(date: string | null | undefined): string {
  if (!date) return '—'
  const p = parts(date)
  return `${p.d} ${MONTHS[p.m - 1]} ${p.y}`
}

/** "08:05" from a LocalDateTime or LocalTime string */
export function fmtTime(dt: string | null | undefined): string {
  if (!dt) return '—'
  const t = dt.includes('T') ? dt.split('T')[1] : dt
  return t.slice(0, 5)
}

/** "18 Dec, 08:05" */
export function fmtDateTime(dt: string | null | undefined): string {
  if (!dt) return '—'
  const p = parts(dt)
  return `${p.d} ${MONTHS[p.m - 1]}, ${fmtTime(dt)}`
}

/** 455 -> "7h 35m" */
export function fmtMinutes(min: number | null | undefined): string {
  if (min === null || min === undefined) return '—'
  const h = Math.floor(min / 60)
  const m = min % 60
  return h ? `${h}h ${m.toString().padStart(2, '0')}m` : `${m}m`
}

export function monthLabel(ym: string): string {
  const [y, m] = ym.split('-').map(Number)
  return `${MONTHS[m - 1]} ${y}`
}

/** "2026-12-18" in the browser's local calendar (used only for defaults in pickers). */
export function isoDate(d: Date): string {
  const z = (n: number) => n.toString().padStart(2, '0')
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`
}

export function addDays(iso: string, n: number): string {
  const p = parts(iso)
  const d = new Date(Date.UTC(p.y, p.m - 1, p.d + n))
  return d.toISOString().slice(0, 10)
}

export function shiftMonth(ym: string, n: number): string {
  const [y, m] = ym.split('-').map(Number)
  const d = new Date(Date.UTC(y, m - 1 + n, 1))
  return d.toISOString().slice(0, 7)
}

export function titleCase(s: string | null | undefined): string {
  if (!s) return ''
  return s
    .toLowerCase()
    .split('_')
    .map(w => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ')
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(w => w[0]!.toUpperCase())
    .join('')
}
