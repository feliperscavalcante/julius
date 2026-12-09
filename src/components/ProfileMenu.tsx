import { EyeOff, KeyRound, LogOut, Palette, Users } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../features/auth/AuthContext'
import ChangePasswordForm from '../features/auth/ChangePasswordForm'
import { useSettings } from '../features/settings/SettingsContext'

/** Menu do usuário no cabeçalho: nome, e-mail, atalhos e sair. */
export default function ProfileMenu() {
  const { profile, user, signOut } = useAuth()
  const { hideValues, setHideValues } = useSettings()
  const [open, setOpen] = useState(false)
  const [changingPassword, setChangingPassword] = useState(false)
  const navigate = useNavigate()
  const ref = useRef<HTMLDivElement>(null)

  // Fecha ao tocar fora ou apertar Esc
  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent | TouchEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onDown)
    document.addEventListener('touchstart', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('touchstart', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const name = profile?.display_name ?? user?.email ?? ''
  const initial = name.trim().charAt(0).toUpperCase() || '?'

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Abrir menu do perfil"
        onClick={() => setOpen((v) => !v)}
        className="flex h-9 items-center gap-2 rounded-full pr-1 pl-1 hover:bg-slate-100 md:pr-3"
      >
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-700 text-sm font-bold text-white">
          {initial}
        </span>
        <span className="hidden max-w-32 truncate text-sm font-medium text-slate-700 md:inline">{name}</span>
      </button>

      {open && (
        <div
          role="menu"
          className="absolute top-11 right-0 z-40 w-64 overflow-hidden rounded-2xl bg-white shadow-xl ring-1 ring-slate-200"
        >
          <div className="border-b border-slate-100 px-4 py-3">
            <p className="truncate font-semibold">{profile?.display_name ?? 'Você'}</p>
            <p className="truncate text-xs text-slate-500">{user?.email}</p>
          </div>
          <div className="py-1">
            <button
              role="menuitemcheckbox"
              aria-checked={hideValues}
              onClick={() => void setHideValues(!hideValues)}
              className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm text-slate-700 hover:bg-slate-50"
            >
              <EyeOff aria-hidden="true" size={18} />
              Ocultar valores
              <span
                className={`ml-auto h-5 w-9 rounded-full p-0.5 transition ${hideValues ? 'bg-brand-600' : 'bg-slate-300'}`}
                aria-hidden="true"
              >
                <span
                  className={`block h-4 w-4 rounded-full bg-white transition ${hideValues ? 'translate-x-4' : ''}`}
                />
              </span>
            </button>
            <button
              role="menuitem"
              onClick={() => {
                setOpen(false)
                navigate('/compartilhamento')
              }}
              className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm text-slate-700 hover:bg-slate-50"
            >
              <Users aria-hidden="true" size={18} />
              Compartilhamento
            </button>
            <button
              role="menuitem"
              onClick={() => {
                setOpen(false)
                navigate('/preferencias')
              }}
              className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm text-slate-700 hover:bg-slate-50"
            >
              <Palette aria-hidden="true" size={18} />
              Preferências
            </button>
            <button
              role="menuitem"
              onClick={() => {
                setOpen(false)
                setChangingPassword(true)
              }}
              className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm text-slate-700 hover:bg-slate-50"
            >
              <KeyRound aria-hidden="true" size={18} />
              Alterar senha
            </button>
            <button
              role="menuitem"
              onClick={() => void signOut()}
              className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm text-red-600 hover:bg-red-50"
            >
              <LogOut aria-hidden="true" size={18} />
              Sair
            </button>
          </div>
        </div>
      )}
      {changingPassword && <ChangePasswordForm onClose={() => setChangingPassword(false)} />}
    </div>
  )
}
