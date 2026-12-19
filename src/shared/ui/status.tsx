import { Badge, Tone } from './kit'
import { titleCase } from '@/lib/format'

const ATTENDANCE: Record<string, Tone> = { PRESENT: 'success', LATE: 'warning', ABSENT: 'danger', ON_LEAVE: 'info' }
const LEAVE: Record<string, Tone> = { PENDING: 'warning', APPROVED: 'success', REJECTED: 'danger', CANCELLED: 'neutral' }
const ACCOUNT: Record<string, Tone> = { PENDING: 'warning', ACTIVE: 'success', SUSPENDED: 'danger' }
const ROLE: Record<string, Tone> = { ADMIN: 'accent', MANAGER: 'info', EMPLOYEE: 'neutral' }
const BOARD: Record<string, [Tone, string]> = {
  IN: ['success', 'In office'],
  OUT: ['neutral', 'Checked out'],
  NOT_IN: ['danger', 'Not in'],
  ON_LEAVE: ['info', 'On leave'],
  OFF: ['neutral', 'Off today'],
}

export const AttendanceBadge = ({ status }: { status: string }) => <Badge tone={ATTENDANCE[status] ?? 'neutral'}>{titleCase(status)}</Badge>
export const LeaveBadge = ({ status }: { status: string }) => <Badge tone={LEAVE[status] ?? 'neutral'}>{titleCase(status)}</Badge>
export const AccountBadge = ({ status }: { status: string }) => <Badge tone={ACCOUNT[status] ?? 'neutral'}>{titleCase(status)}</Badge>
export const RoleBadge = ({ role }: { role: string }) => <Badge tone={ROLE[role] ?? 'neutral'}>{titleCase(role)}</Badge>
export function BoardBadge({ state }: { state: string }) {
  const [tone, label] = BOARD[state] ?? ['neutral', state]
  return <Badge tone={tone}>{label}</Badge>
}

/** Colours shared by the calendar, chart legend and map pins. */
export const STATUS_COLORS = {
  present: '#2ee59d',
  late: '#f0b429',
  absent: '#ff6b6b',
  onLeave: '#6cb6ff',
}

export const REASON_LABELS: Record<string, string> = {
  OUTSIDE_GEOFENCE: 'Outside office area',
  LOW_ACCURACY: 'GPS too inaccurate',
  STALE_POSITION: 'Old GPS reading',
  IMPOSSIBLE_TRAVEL: 'Impossible travel (possible spoofing)',
  DEVICE_MISMATCH: 'Unrecognised device',
  IP_NOT_ALLOWED: 'Not on office network',
  NO_OFFICE_CONFIGURED: 'No office configured',
  ALREADY_CHECKED_IN: 'Already checked in',
  ALREADY_CHECKED_OUT: 'Already checked out',
  NOT_CHECKED_IN: 'Not checked in',
  ACCOUNT_INACTIVE: 'Account inactive',
}
