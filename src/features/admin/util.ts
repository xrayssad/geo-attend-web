export { fmtDate, fmtTime, fmtDay, fmtDateTime, fmtMinutes, titleCase, isoDate, addDays } from '@/lib/format'
import { formatDistance } from '@/lib/geo'

export const formatDistanceSafe = (m: number | null | undefined) => (m == null ? '—' : formatDistance(m))
