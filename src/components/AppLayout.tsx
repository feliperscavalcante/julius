import { Eye, EyeOff, Menu, Plus } from 'lucide-react'
import { Suspense, useCallback, useEffect, useState } from 'react'
import { Outlet, useSearchParams } from 'react-router-dom'
import { useAccounts } from '../features/accounts/api'
import { useWeeklyAutoSnapshot } from '../features/backups/api'
import { useSettings } from '../features/settings/SettingsContext'
import { useDataOwner } from '../features/sharing/DataOwnerContext'
import AppStatus from '../features/pwa/AppStatus'
import { isStandalone } from '../features/pwa/install'
import { useDoubleBackToExit } from '../lib/backButton'
import { useFeedback } from './feedback/FeedbackContext'
import type { TxMode } from '../features/transactions/modes'
import { FabMenu } from '../features/transactions/NewTransactionMenu'
import TransactionEditor from '../features/transactions/TransactionEditor'
import { useCards } from '../features/cards/api'
import { todayIso } from '../lib/dates'
import { usePrefetchCoreData } from '../lib/usePrefetchCoreData'
import ProfileMenu from './ProfileMenu'
import { DesktopSideNav, MobileDrawer } from './SideNav'
import { ListSkeleton } from './ui'

export default function AppLayout() {
  usePrefetchCoreData()
  const { hideValues, setHideValues } = useSettings()
  const { readOnly, ownerName, ownerId, stopViewing } = useDataOwner()
  const accounts = useAccounts()
  const [menuOpen, setMenuOpen] = useState(false)
  const [creating, setCreating] = useState<TxMode | null>(null)
  const [fabOpen, setFabOpen] = useState(false)
  const cards = useCards()
  const hasCards = (cards.data ?? []).some((c) => !c.archived)
  const closeFab = useCallback(() => setFabOpen(false), [])
  const closeMenu = useCallback(() => setMenuOpen(false), [])

  const hasAccounts = (accounts.data ?? []).some((a) => !a.archived)
  // Cópia automática semanal (só dos meus dados, nunca ao ver os de outra pessoa)
  useWeeklyAutoSnapshot(!readOnly, (accounts.data ?? []).length > 0)

  // App instalado: voltar na primeira tela pede um segundo "voltar" para fechar
  const { toast } = useFeedback()
  useDoubleBackToExit(isStandalone(), () => toast('Deslize de novo para sair do Julius'))

  // Atalho do ícone instalado ("Novo lançamento"): abre o formulário direto
  const [params, setParams] = useSearchParams()
  const wantsNew = params.get('novo') === '1'
  useEffect(() => {
    if (!wantsNew || accounts.isLoading) return
    setParams({}, { replace: true })
    if (!readOnly && hasAccounts) setFabOpen(true)
  }, [wantsNew, accounts.isLoading, readOnly, hasAccounts, setParams])

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white pt-[env(safe-area-inset-top)] print:hidden">
        <div className="flex h-14 items-center justify-between gap-2 px-2 sm:px-4">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              aria-label="Abrir menu"
              aria-expanded={menuOpen}
              className="flex h-10 w-10 items-center justify-center rounded-full text-slate-700 hover:bg-slate-100 lg:hidden"
            >
              <Menu aria-hidden="true" size={22} />
            </button>
            <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" className="h-8 w-8" />
            <span className="ml-1 text-lg font-bold text-brand-700">Julius</span>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => void setHideValues(!hideValues)}
              aria-pressed={hideValues}
              aria-label={hideValues ? 'Mostrar valores' : 'Ocultar valores'}
              title={hideValues ? 'Mostrar valores' : 'Ocultar valores'}
              className="flex h-10 w-10 items-center justify-center rounded-full text-slate-600 hover:bg-slate-100"
            >
              {hideValues ? <EyeOff aria-hidden="true" size={20} /> : <Eye aria-hidden="true" size={20} />}
            </button>
            <ProfileMenu />
          </div>
        </div>
      </header>

      <DesktopSideNav />
      <MobileDrawer open={menuOpen} onClose={closeMenu} />

      <div className="lg:pl-60 print:pl-0">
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

        {/* pb-28: espaço para o botão "+" não cobrir o fim das listas */}
        <main className="mx-auto max-w-5xl p-4 pb-28 print:max-w-none print:p-0">
          {/* A chave refaz a tela ao trocar de pessoa ou ao ocultar/mostrar valores */}
          <Suspense fallback={<ListSkeleton rows={3} />}>
            <Outlet key={`${ownerId}-${hideValues ? 'ocultos' : 'visiveis'}`} />
          </Suspense>
        </main>
      </div>

      {/* Novo lançamento, disponível em todas as telas: o "+" abre o menu de tipos */}
      {!readOnly && hasAccounts && (
        <>
          <FabMenu open={fabOpen} hasCards={hasCards} onPick={setCreating} onClose={closeFab} />
          <button
            onClick={() => setFabOpen((v) => !v)}
            aria-label={fabOpen ? 'Fechar menu de lançamento' : 'Novo lançamento'}
            aria-expanded={fabOpen}
            aria-haspopup="menu"
            title="Novo lançamento"
            className="fixed right-4 bottom-[max(1.25rem,env(safe-area-inset-bottom))] z-[45] flex h-14 w-14 items-center justify-center rounded-full bg-brand-700 text-white shadow-lg transition hover:brightness-110 sm:right-6 sm:bottom-6 print:hidden"
          >
            <Plus aria-hidden="true" size={28} className={`transition-transform ${fabOpen ? 'rotate-45' : ''}`} />
          </button>
        </>
      )}

      <AppStatus />
      {creating && (
        <TransactionEditor
          transaction={null}
          defaultDate={todayIso()}
          defaultMode={creating}
          onClose={() => setCreating(null)}
        />
      )}
    </div>
  )
}
