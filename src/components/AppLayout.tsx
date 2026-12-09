import { Outlet } from 'react-router-dom'
import { useAuth } from '../features/auth/AuthContext'
import { Button } from './ui'

export default function AppLayout() {
  const { profile, signOut } = useAuth()

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4">
          <div className="flex items-center gap-2">
            <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" className="h-8 w-8" />
            <span className="text-lg font-bold text-brand-700">Julius</span>
          </div>
          <div className="flex items-center gap-3">
            {profile && <span className="hidden text-sm text-slate-600 sm:inline">{profile.display_name}</span>}
            <Button variant="secondary" className="h-9" onClick={() => void signOut()}>
              Sair
            </Button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-5xl p-4">
        <Outlet />
      </main>
    </div>
  )
}
