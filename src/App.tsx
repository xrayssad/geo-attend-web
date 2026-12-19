import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { ToastProvider } from './shared/ui/Toast'
import { AuthProvider, RequireAuth } from './lib/auth'
import { LoginPage } from './features/auth/LoginPage'
import { RegisterPage } from './features/auth/RegisterPage'
import { AppLayout } from './features/layout/AppLayout'
import { CheckInPage } from './features/employee/CheckInPage'
import { HistoryPage } from './features/employee/HistoryPage'
import { LeavePage } from './features/employee/LeavePage'
import { TasksPage } from './features/employee/TasksPage'
import { ProfilePage } from './features/employee/ProfilePage'
import { DashboardPage } from './features/admin/DashboardPage'
import { ReportsPage } from './features/admin/ReportsPage'
import { ApprovalsPage } from './features/admin/ApprovalsPage'
import { PeoplePage } from './features/admin/PeoplePage'
import { OfficesPage } from './features/admin/OfficesPage'
import { HolidaysPage } from './features/admin/HolidaysPage'
import { SecurityPage } from './features/admin/SecurityPage'

const STAFF = ['ADMIN', 'MANAGER'] as const

export default function App() {
  return (
    <ToastProvider>
      <BrowserRouter>
        <AuthProvider>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route
              path="/app"
              element={
                <RequireAuth>
                  <AppLayout />
                </RequireAuth>
              }
            >
              <Route index element={<CheckInPage />} />
              <Route path="history" element={<HistoryPage />} />
              <Route path="leave" element={<LeavePage />} />
              <Route path="tasks" element={<TasksPage />} />
              <Route path="profile" element={<ProfilePage />} />
              {(
                [
                  ['dashboard', <DashboardPage />],
                  ['reports', <ReportsPage />],
                  ['approvals', <ApprovalsPage />],
                  ['people', <PeoplePage />],
                  ['offices', <OfficesPage />],
                  ['holidays', <HolidaysPage />],
                  ['security', <SecurityPage />],
                ] as const
              ).map(([path, page]) => (
                <Route key={path} path={path} element={<RequireAuth roles={[...STAFF]}>{page}</RequireAuth>} />
              ))}
            </Route>
            <Route path="*" element={<Navigate to="/app" replace />} />
          </Routes>
        </AuthProvider>
      </BrowserRouter>
    </ToastProvider>
  )
}
