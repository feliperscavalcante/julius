import { ArrowLeftRight, CreditCard, Ellipsis, Eye, EyeOff, House, Landmark, type LucideIcon } from 'lucide-react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { MORE_ITEMS } from './moreItems'
import { usePrefetchCoreData } from '../lib/usePrefetchCoreData'
import { useWeeklyAutoSnapshot } from '../features/backups/api'
import { useAccounts } from '../features/accounts/api'
import { useSettings } from '../features/settings/SettingsContext'
import { useDataOwner } from '../features/sharing/DataOwnerContext'
import ProfileMenu from './ProfileMenu'
import { ListSkeleton } from './ui'
import { Suspense } from 'react'

const NAV_ITEMS: { to: string; label: string; Icon: LucideIcon; end: boolean }[] = [
  { to: '/', label: 'Início', Icon: House, end: true },
  { to: '/lancamentos', label: 'Lançamentos', Icon: ArrowLeftRight, end: false },
  { to: '/cartoes', label: 'Cartões', Icon: CreditCard, end: false },
  { to: '/contas', label: 'Contas', Icon: Landmark, end: false },
  { to: '/mais', label: 'Mais', Icon: Ellipsis, end: false },
]

/** Rotas que ficam dentro de "Mais": a aba fica destacada nelas também. */
const MORE_PATHS = MORE_ITEMS.map((i) => i.to)

export default function AppLayout() {
  usePrefetchCoreData()
  const { pathname } = useLocation()
  const inMore = MORE_PATHS.some((p) => pathname.startsWith(p))
  const isActiveItem = (to: string, isActive: boolean) => isActive || (to === '/mais' && inMore)
  const { hideValues, setHideValues } = useSettings()
  const { readOnly, ownerName, ownerId, stopViewing } = useDataOwner()
  const accounts = useAccounts()
  // Cópia automática semanal (só dos meus dados, nunca ao ver os de outra pessoa)
  useWeeklyAutoSnapshot(!readOnly, (accounts.data ?? []).length > 0)

  return (
    <div className="min-h-screen pb-20 sm:pb-0 print:pb-0">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white print:hidden">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-4 px-4">
          <div className="flex items-center gap-2">
            <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" className="h-8 w-8" />
            <span className="text-lg font-bold text-brand-700">Julius</span>
          </div>

          <nav className="hidden gap-1 sm:flex" aria-label="Principal">
            {NAV_ITEMS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `rounded-lg px-3 py-2 text-sm font-medium transition ${
                    isActiveItem(item.to, isActive) ? 'bg-brand-50 text-brand-700' : 'text-slate-600 hover:bg-slate-100'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => void setHideValues(!hideValues)}
              aria-pressed={hideValues}
              aria-label={hideValues ? 'Mostrar valores' : 'Ocultar valores'}
              title={hideValues ? 'Mostrar valores' : 'Ocultar valores'}
              className="flex h-9 w-9 items-center justify-center rounded-full text-slate-600 hover:bg-slate-100"
            >
              {hideValues ? <EyeOff aria-hidden="true" size={20} /> : <Eye aria-hidden="true" size={20} />}
            </button>
            <ProfileMenu />
          </div>
        </div>
      </header>

      {readOnly && (
        <div className="sticky top-14 z-10 border-b border-amber-200 bg-amber-50 print:hidden">
          <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-2 text-sm text-amber-900">
            <Eye aria-hidden="true" size={18} className="shrink-0" />
            <span className="min-w-0 flex-1">
              Vendo as finanças de <strong>{ownerName}</strong>. Somente leitura.
            </span>
            <button onClick={stopViewing} className="shrink-0 font-semibold underline">
              Voltar às minhas
            </button>
          </div>
        </div>
      )}

      <main className="mx-auto max-w-5xl p-4 print:max-w-none print:p-0">
        {/* A chave refaz a tela ao trocar de pessoa ou ao ocultar/mostrar valores */}
        <Suspense fallback={<ListSkeleton rows={3} />}>
          <Outlet key={`${ownerId}-${hideValues ? 'ocultos' : 'visiveis'}`} />
        </Suspense>
      </main>

      <nav
        aria-label="Principal"
        className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 print:hidden border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] sm:hidden"
      >
        {NAV_ITEMS.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className={({ isActive }) =>
              `flex h-16 flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
                isActiveItem(item.to, isActive) ? 'text-brand-700' : 'text-slate-500'
              }`
            }
          >
            {({ isActive: routeActive }) => {
              const isActive = isActiveItem(item.to, routeActive)
              return (
                <>
                  <span
                    className={`flex h-7 w-12 items-center justify-center rounded-full transition ${isActive ? 'bg-brand-100' : ''}`}
                  >
                    <item.Icon aria-hidden="true" size={20} strokeWidth={isActive ? 2.4 : 2} />
                  </span>
                  {item.label}
                </>
              )
            }}
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
