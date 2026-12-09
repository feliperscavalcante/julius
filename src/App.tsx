import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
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
import CategoriesPage from './features/categories/CategoriesPage'
import DashboardPage from './features/dashboard/DashboardPage'
import GoalsPage from './features/goals/GoalsPage'
import MorePage from './pages/MorePage'
import ReportsPage from './features/reports/ReportsPage'
import { SettingsProvider } from './features/settings/SettingsProvider'
import { DataOwnerProvider } from './features/sharing/DataOwnerProvider'
import SharingPage from './features/sharing/SharingPage'
import TransactionsPage from './features/transactions/TransactionsPage'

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
            <Route path="/mais" element={<MorePage />} />
            <Route path="/relatorios" element={<ReportsPage />} />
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
