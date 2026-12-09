import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { lazy } from 'react'
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import AppLayout from './components/AppLayout'
import { FeedbackProvider } from './components/feedback/FeedbackProvider'
import { FullScreenLoader } from './components/ui'
import AccountsPage from './features/accounts/AccountsPage'
import CardDetailPage from './features/cards/CardDetailPage'
import CardsPage from './features/cards/CardsPage'
import { useAuth } from './features/auth/AuthContext'
import { AuthProvider } from './features/auth/AuthProvider'
import LoginPage from './features/auth/LoginPage'
import UpdatePasswordPage from './features/auth/UpdatePasswordPage'
import DashboardPage from './features/dashboard/DashboardPage'
import { SettingsProvider } from './features/settings/SettingsProvider'
import { DataOwnerProvider } from './features/sharing/DataOwnerProvider'
import TransactionsPage from './features/transactions/TransactionsPage'

// Telas menos usadas são baixadas só quando abertas, deixando a abertura do app mais leve
const CategoriesPage = lazy(() => import('./features/categories/CategoriesPage'))
const GoalsPage = lazy(() => import('./features/goals/GoalsPage'))
const ReportsPage = lazy(() => import('./features/reports/ReportsPage'))
const SharingPage = lazy(() => import('./features/sharing/SharingPage'))
const PreferencesPage = lazy(() => import('./features/settings/PreferencesPage'))
const BackupsPage = lazy(() => import('./features/backups/BackupsPage'))
const BudgetsPage = lazy(() => import('./features/budgets/BudgetsPage'))
const CalendarPage = lazy(() => import('./features/calendar/CalendarPage'))

const queryClient = new QueryClient({
  defaultOptions: {
    // Os dados ficam "frescos" por 5 minutos. Toda alteração feita no app
    // já invalida o que mudou, então não há risco de ver dado desatualizado.
    queries: { staleTime: 5 * 60_000, gcTime: 30 * 60_000, retry: 1, refetchOnWindowFocus: true },
  },
})

function AuthGate() {
  const { loading, session, recoveringPassword } = useAuth()

  if (loading) return <FullScreenLoader />
  if (recoveringPassword) return <UpdatePasswordPage />
  if (!session) return <LoginPage />

  return (
    <SettingsProvider>
      <DataOwnerProvider>
        <Routes>
          <Route element={<AppLayout />}>
            <Route path="/" element={<DashboardPage />} />
            <Route path="/lancamentos" element={<TransactionsPage />} />
            <Route path="/cartoes" element={<CardsPage />} />
            <Route path="/cartoes/:id" element={<CardDetailPage />} />
            <Route path="/contas" element={<AccountsPage />} />
            <Route path="/categorias" element={<CategoriesPage />} />
            <Route path="/objetivos" element={<GoalsPage />} />
            <Route path="/mais" element={<Navigate to="/" replace />} />
            <Route path="/relatorios" element={<ReportsPage />} />
            <Route path="/preferencias" element={<PreferencesPage />} />
            <Route path="/restauracao" element={<BackupsPage />} />
            <Route path="/orcamentos" element={<BudgetsPage />} />
            <Route path="/calendario" element={<CalendarPage />} />
            <Route path="/compartilhamento" element={<SharingPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </DataOwnerProvider>
    </SettingsProvider>
  )
}

// HashRouter (URLs com #) funciona no GitHub Pages sem configuração extra de servidor.
export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <FeedbackProvider>
        <AuthProvider>
          <HashRouter>
            <AuthGate />
          </HashRouter>
        </AuthProvider>
      </FeedbackProvider>
    </QueryClientProvider>
  )
}
