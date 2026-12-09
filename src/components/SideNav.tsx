import { LogOut, Moon, Sun, X, Download } from 'lucide-react'
import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { useBackToClose } from '../lib/backButton'
import { NavLink, useLocation } from 'react-router-dom'
import { useAuth } from '../features/auth/AuthContext'
import { useSettings } from '../features/settings/SettingsContext'
import { resolveDark } from '../features/settings/theme'
import { useDataOwner } from '../features/sharing/DataOwnerContext'
import { useInstall } from '../features/pwa/install'
import { NAV_SECTIONS } from './navigation'

/** Lista de navegação, usada no menu lateral do celular e na barra fixa do computador. */
function NavList({ onNavigate }: { onNavigate?: () => void }) {
  const { readOnly } = useDataOwner()
  return (
    <nav aria-label="Principal" className="flex flex-col gap-4">
      {NAV_SECTIONS.map((section, i) => {
        const items = section.items.filter((item) => !(readOnly && item.ownOnly))
        if (!items.length) return null
        return (
          <div key={i}>
            {section.title && (
              <p className="mb-1 px-3 text-xs font-semibold tracking-wide text-slate-500 uppercase">{section.title}</p>
            )}
            <ul className="flex flex-col gap-0.5">
              {items.map(({ to, label, Icon, end }) => (
                <li key={to}>
                  <NavLink
                    to={to}
                    end={end}
                    onClick={onNavigate}
                    className={({ isActive }) =>
                      `flex h-11 items-center gap-3 rounded-full px-3 text-sm font-medium transition ${
                        isActive ? 'bg-brand-100 text-brand-900' : 'text-slate-700 hover:bg-slate-100'
                      }`
                    }
                  >
                    <Icon aria-hidden="true" size={20} />
                    {label}
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        )
      })}
    </nav>
  )
}

/** Barra lateral fixa, visível a partir de telas largas (computador). */
export function DesktopSideNav() {
  return (
    <aside className="fixed top-14 bottom-0 left-0 hidden w-60 overflow-y-auto border-r border-slate-200 bg-white p-3 lg:block print:hidden">
      <NavList />
    </aside>
  )
}

/** Menu lateral do celular, aberto pelo botão ☰. */
export function MobileDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { profile, user, signOut } = useAuth()
  const { theme, setTheme } = useSettings()
  const { state: installState, install } = useInstall()
  const { pathname } = useLocation()
  const dark = resolveDark(theme)

  useBackToClose(open, onClose)
  // Fecha ao trocar de tela e com a tecla Esc; trava a rolagem do fundo
  useEffect(() => {
    onClose()
  }, [pathname, onClose])
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = previous
    }
  }, [open, onClose])

  const name = profile?.display_name ?? user?.email ?? ''

  return createPortal(
    <div className={`fixed inset-0 z-50 lg:hidden ${open ? '' : 'pointer-events-none'}`} aria-hidden={!open}>
      <button
        aria-label="Fechar menu"
        tabIndex={open ? 0 : -1}
        onClick={onClose}
        className={`absolute inset-0 bg-black/50 transition-opacity ${open ? 'opacity-100' : 'opacity-0'}`}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Menu"
        className={`absolute inset-y-0 left-0 flex w-[82%] max-w-xs flex-col bg-white shadow-xl transition-transform duration-200 ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center gap-3 border-b border-slate-100 px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-4">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand-700 text-lg font-bold text-white">
            {name.charAt(0).toUpperCase() || '?'}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold">{profile?.display_name ?? 'Você'}</p>
            <p className="truncate text-xs text-slate-500">{user?.email}</p>
          </div>
          <button
            onClick={onClose}
            aria-label="Fechar menu"
            className="rounded-full p-2 text-slate-500 hover:bg-slate-100"
          >
            <X aria-hidden="true" size={20} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-3">
          <NavList onNavigate={onClose} />
        </div>

        <div className="flex flex-col gap-0.5 border-t border-slate-100 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          {installState === 'available' && (
            <button
              onClick={() => void install()}
              className="flex h-11 items-center gap-3 rounded-full px-3 text-sm font-medium text-brand-700 hover:bg-slate-100"
            >
              <Download aria-hidden="true" size={20} />
              Instalar aplicativo
            </button>
          )}
          <button
            onClick={() => void setTheme(dark ? 'light' : 'dark')}
            className="flex h-11 items-center gap-3 rounded-full px-3 text-sm font-medium text-slate-700 hover:bg-slate-100"
          >
            {dark ? <Sun aria-hidden="true" size={20} /> : <Moon aria-hidden="true" size={20} />}
            {dark ? 'Modo claro' : 'Modo escuro'}
          </button>
          <button
            onClick={() => void signOut()}
            className="flex h-11 items-center gap-3 rounded-full px-3 text-sm font-medium text-red-600 hover:bg-red-50"
          >
            <LogOut aria-hidden="true" size={20} />
            Sair
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
