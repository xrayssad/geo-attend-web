import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { api, setUnauthorizedHandler, tokenStore } from './api'
import type { AuthResponse, Role, User } from './types'

const EXP_KEY = 'geoattend.expiresAt'

interface AuthState {
  user: User | null
  loading: boolean
  /** Returns the response so the caller can show the "awaiting approval" message. */
  login: (email: string, password: string) => Promise<AuthResponse>
  logout: () => void
  setUser: (u: User) => void
  isAdmin: boolean
  isStaff: boolean
}

const AuthContext = createContext<AuthState | null>(null)

function tokenValid(): boolean {
  const t = tokenStore.get()
  const exp = localStorage.getItem(EXP_KEY)
  return !!t && (!exp || new Date(exp).getTime() > Date.now())
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(tokenValid())

  const logout = useCallback(() => {
    tokenStore.clear()
    localStorage.removeItem(EXP_KEY)
    setUser(null)
  }, [])

  useEffect(() => {
    setUnauthorizedHandler(logout)
    if (!tokenValid()) {
      logout()
      return
    }
    api
      .get<User>('/me')
      .then(setUser)
      .catch(logout)
      .finally(() => setLoading(false))
  }, [logout])

  // Sign out exactly when the token expires, even if the tab stays open.
  useEffect(() => {
    const exp = localStorage.getItem(EXP_KEY)
    if (!user || !exp) return
    const ms = new Date(exp).getTime() - Date.now()
    const t = setTimeout(logout, Math.max(0, Math.min(ms, 2 ** 31 - 1)))
    return () => clearTimeout(t)
  }, [user, logout])

  const login = useCallback(async (email: string, password: string) => {
    const res = await api.post<AuthResponse>('/auth/login', { email, password })
    if (res.token) {
      tokenStore.set(res.token)
      if (res.expiresAt) localStorage.setItem(EXP_KEY, res.expiresAt)
      setUser(res.user)
    }
    return res
  }, [])

  const value = useMemo<AuthState>(
    () => ({
      user,
      loading,
      login,
      logout,
      setUser,
      isAdmin: user?.role === 'ADMIN',
      isStaff: user?.role === 'ADMIN' || user?.role === 'MANAGER',
    }),
    [user, loading, login, logout],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}

export function RequireAuth({ children, roles }: { children: ReactNode; roles?: Role[] }) {
  const { user, loading } = useAuth()
  const location = useLocation()
  if (loading) {
    return (
      <div className="center-screen">
        <span className="spinner lg" />
      </div>
    )
  }
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  if (roles && !roles.includes(user.role)) return <Navigate to="/app" replace />
  return <>{children}</>
}

/** Where a user lands after signing in. */
export function homeFor(role: Role) {
  return role === 'EMPLOYEE' ? '/app' : '/app/dashboard'
}
