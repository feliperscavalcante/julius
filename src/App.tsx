import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import AppLayout from './components/AppLayout'
import { FullScreenLoader } from './components/ui'
import { useAuth } from './features/auth/AuthContext'
import { AuthProvider } from './features/auth/AuthProvider'
import LoginPage from './features/auth/LoginPage'
import UpdatePasswordPage from './features/auth/UpdatePasswordPage'
import HomePage from './pages/HomePage'

function AuthGate() {
  const { loading, session, recoveringPassword } = useAuth()

  if (loading) return <FullScreenLoader />
  if (recoveringPassword) return <UpdatePasswordPage />
  if (!session) return <LoginPage />

  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route path="/" element={<HomePage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}

// HashRouter (URLs com #) funciona no GitHub Pages sem configuração extra de servidor.
export default function App() {
  return (
    <AuthProvider>
      <HashRouter>
        <AuthGate />
      </HashRouter>
    </AuthProvider>
  )
}
