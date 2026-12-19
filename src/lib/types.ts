// Mirrors the backend DTOs (com.geoattend.dto.response). Date-times are
// LocalDateTime strings in the office time zone ("2026-12-18T08:05:00").

export type Role = 'ADMIN' | 'MANAGER' | 'EMPLOYEE'
export type AccountStatus = 'PENDING' | 'ACTIVE' | 'SUSPENDED'
export type AttendanceStatus = 'PRESENT' | 'LATE' | 'ABSENT' | 'ON_LEAVE'
export type LeaveStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED'
export type LeaveType = 'ANNUAL' | 'SICK' | 'MATERNITY' | 'PATERNITY' | 'COMPASSIONATE' | 'UNPAID' | 'OTHER'
export type DayOfWeek = 'MONDAY' | 'TUESDAY' | 'WEDNESDAY' | 'THURSDAY' | 'FRIDAY' | 'SATURDAY' | 'SUNDAY'

export const LEAVE_TYPES: LeaveType[] = ['ANNUAL', 'SICK', 'MATERNITY', 'PATERNITY', 'COMPASSIONATE', 'UNPAID', 'OTHER']
export const DAYS: DayOfWeek[] = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY']

export interface User {
  id: string
  fullName: string
  email: string
  employeeCode: string
  phone: string | null
  department: string | null
  jobTitle: string | null
  role: Role
  status: AccountStatus
  assignedLocationId: string | null
  assignedLocationName: string | null
  deviceBound: boolean
  lastLoginAt: string | null
  createdAt: string | null
}

export interface AuthResponse {
  token: string | null
  expiresAt: string | null
  user: User
  message: string | null
}

export interface Office {
  id: string
  name: string
  address: string | null
  latitude: number
  longitude: number
  radius: number
  active: boolean
  workStart: string
  workEnd: string
  graceMinutes: number
  workDays: DayOfWeek[]
  allowedIps: string | null
  requireCheckoutInside: boolean
  /** "Name (Role)" of whoever last created or changed the office */
  updatedBy?: string | null
  updatedAt?: string | null
}

export interface Attendance {
  id: string
  userId: string
  userFullName: string
  employeeCode: string
  department: string | null
  workDate: string
  status: AttendanceStatus
  locationId: string | null
  locationName: string | null
  checkInTime: string | null
  checkInLat: number | null
  checkInLng: number | null
  checkInAccuracy: number | null
  checkInDistance: number | null
  checkOutTime: string | null
  checkOutLat: number | null
  checkOutLng: number | null
  checkOutAccuracy: number | null
  checkOutDistance: number | null
  autoCheckedOut: boolean
  lateMinutes: number
  workedMinutes: number | null
  notes: string | null
}

export interface Leave {
  id: string
  userId: string
  userFullName: string
  department: string | null
  type: LeaveType
  startDate: string
  endDate: string
  days: number
  reason: string | null
  status: LeaveStatus
  reviewedByName: string | null
  reviewNote: string | null
  reviewedAt: string | null
  createdAt: string
}

export interface TodayStatus {
  date: string
  serverTime: string
  workDay: boolean
  holidayName: string | null
  leave: Leave | null
  attendance: Attendance | null
  offices: Office[]
  maxAccuracyMeters: number
  deviceBound: boolean
}

export interface Summary {
  from: string
  to: string
  workingDays: number
  present: number
  late: number
  absent: number
  onLeave: number
  totalWorkedMinutes: number
  averageCheckIn: string | null
  punctualityRate: number
  attendanceRate: number
  currentStreak: number
}

export interface Task {
  id: string
  content: string
  taskDate: string
  status: 'PENDING' | 'COMPLETED'
  completedAt: string | null
  createdAt: string
}

export interface Holiday {
  id: string
  date: string
  name: string
}

export interface Attempt {
  id: string
  userId: string
  userFullName: string
  type: 'CHECK_IN' | 'CHECK_OUT'
  success: boolean
  reason: string | null
  message: string | null
  latitude: number | null
  longitude: number | null
  accuracy: number | null
  distanceMeters: number | null
  locationName: string | null
  deviceId: string | null
  ipAddress: string | null
  createdAt: string
}

export type BoardState = 'IN' | 'OUT' | 'NOT_IN' | 'ON_LEAVE' | 'OFF'

export interface BoardEntry {
  userId: string
  fullName: string
  employeeCode: string
  department: string | null
  locationName: string | null
  state: BoardState
  late: boolean
  lateMinutes: number
  checkInTime: string | null
  checkOutTime: string | null
  checkInLat: number | null
  checkInLng: number | null
  distance: number | null
}

export interface DayStat {
  date: string
  present: number
  late: number
  absent: number
  onLeave: number
}

export interface Dashboard {
  date: string
  expectedToday: number
  checkedIn: number
  currentlyIn: number
  late: number
  notYetIn: number
  onLeave: number
  pendingLeaves: number
  pendingAccounts: number
  rejectedAttemptsToday: number
  trend: DayStat[]
  board: BoardEntry[]
  offices: Office[]
}
