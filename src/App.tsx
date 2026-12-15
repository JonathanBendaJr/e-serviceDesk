import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AuthProvider } from './context/AuthContext'
import { TicketProvider } from './context/TicketContext'
import { OrgProvider } from './context/OrgContext'
import { ThemeProvider } from './context/ThemeContext'
import { WorkingHoursProvider } from './context/WorkingHoursContext'
import { ThemeDecorations } from './components/ui/ThemeDecorations'
import { ToastProvider } from './components/ui/Toast'
import { AppLayout } from './components/layout/AppLayout'

import { Login } from './pages/Login'
import { ForceChangePassword } from './pages/ForceChangePassword'
import { Dashboard } from './pages/Dashboard'
import { NewTicket } from './pages/NewTicket'
import { MyTickets } from './pages/tickets/MyTickets'
import { AllTickets } from './pages/tickets/AllTickets'
import { AssignedTickets } from './pages/tickets/AssignedTickets'
import { TeamTickets } from './pages/tickets/TeamTickets'
import { TicketDetail } from './pages/tickets/TicketDetail'
import { Users } from './pages/Users'
import { KnowledgeBase } from './pages/KnowledgeBase'
import { SLAReports } from './pages/SLAReports'
import { Scorecards } from './pages/Scorecards'
import { Notifications } from './pages/Notifications'
import { Announcements } from './pages/Announcements'
import { Profile } from './pages/Profile'
import { Settings } from './pages/Settings'
import { TeamMembers } from './pages/TeamMembers'
import { Display }         from './pages/Display'
import { DashboardReports } from './pages/DashboardReports'

const queryClient = new QueryClient()

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
      <WorkingHoursProvider>
      <AuthProvider>
        <OrgProvider>
        <TicketProvider>
          <ToastProvider>
            <ThemeDecorations />
            <BrowserRouter>
              <Routes>
                <Route path="/login" element={<Login />} />
                <Route path="/change-password" element={<ForceChangePassword />} />
                <Route path="/display" element={<Display />} />
                <Route element={<AppLayout />}>
                  <Route path="/" element={<Dashboard />} />
                  <Route path="/new-ticket" element={<NewTicket />} />
                  <Route path="/my-tickets" element={<MyTickets />} />
                  <Route path="/tickets" element={<AllTickets />} />
                  <Route path="/assigned-tickets" element={<AssignedTickets />} />
                  <Route path="/team-tickets" element={<TeamTickets />} />
                  <Route path="/tickets/:id" element={<TicketDetail />} />
                  <Route path="/users" element={<Users />} />
                  <Route path="/knowledge" element={<KnowledgeBase />} />
                  <Route path="/sla-reports" element={<SLAReports />} />
                  <Route path="/dashboard-reports" element={<DashboardReports />} />
                  <Route path="/scorecards" element={<Scorecards />} />
                  <Route path="/notifications" element={<Notifications />} />
                  <Route path="/announcements" element={<Announcements />} />
                  <Route path="/profile" element={<Profile />} />
                  <Route path="/settings" element={<Settings />} />
                  <Route path="/team-members" element={<TeamMembers />} />
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Route>
              </Routes>
            </BrowserRouter>
          </ToastProvider>
        </TicketProvider>
        </OrgProvider>
      </AuthProvider>
      </WorkingHoursProvider>
      </ThemeProvider>
    </QueryClientProvider>
  )
}
