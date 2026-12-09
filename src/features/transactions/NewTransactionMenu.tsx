import { ArrowLeftRight, CreditCard, Minus, Plus } from 'lucide-react'
import { useEffect, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Modal } from '../../components/ui'
import { useBackToClose } from '../../lib/backButton'
import type { TxMode } from './modes'

interface Choice {
  mode: TxMode
  label: string
  icon: ReactNode
}

function choices(hasCards: boolean): Choice[] {
  return [
    { mode: 'transfer', label: 'Transferência', icon: <ArrowLeftRight size={20} className="text-amber-500" /> },
    { mode: 'income', label: 'Receita', icon: <Plus size={20} className="text-emerald-500" /> },
    { mode: 'expense', label: 'Despesa', icon: <Minus size={20} className="text-red-500" /> },
    ...(hasCards
      ? [{ mode: 'card' as const, label: 'Despesa no cartão', icon: <CreditCard size={20} className="text-sky-600" /> }]
      : []),
  ]
}

function ChoiceList({ hasCards, onPick }: { hasCards: boolean; onPick: (mode: TxMode) => void }) {
  return (
    <ul className="flex flex-col py-1">
      {choices(hasCards).map((c) => (
        <li key={c.mode}>
          <button
            type="button"
            onClick={() => onPick(c.mode)}
            className="flex h-14 w-full items-center gap-4 px-5 text-left text-base font-medium hover:bg-slate-50"
          >
            <span aria-hidden="true" className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100">
              {c.icon}
            </span>
            {c.label}
          </button>
        </li>
      ))}
    </ul>
  )
}

/** Menu do botão "+" flutuante: escolhe o tipo antes de abrir o formulário. */
export function FabMenu({
  open,
  hasCards,
  onPick,
  onClose,
}: {
  open: boolean
  hasCards: boolean
  onPick: (mode: TxMode) => void
  onClose: () => void
}) {
  useBackToClose(open, onClose)
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null
  return createPortal(
    <div className="fixed inset-0 z-40 print:hidden">
      <button aria-label="Fechar menu" className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div
        role="menu"
        aria-label="Novo lançamento"
        className="absolute right-4 bottom-[calc(max(1.25rem,env(safe-area-inset-bottom))+4.5rem)] w-64 overflow-hidden rounded-2xl bg-white shadow-xl ring-1 ring-slate-200 sm:right-6 sm:bottom-24"
      >
        <ChoiceList
          hasCards={hasCards}
          onPick={(m) => {
            onClose()
            onPick(m)
          }}
        />
      </div>
    </div>,
    document.body,
  )
}

/** Mesmo menu em janela, para botões fora do "+" (ex.: "Lançar neste dia"). */
export function TypeChooser({
  title,
  hasCards,
  onPick,
  onClose,
}: {
  title: string
  hasCards: boolean
  onPick: (mode: TxMode) => void
  onClose: () => void
}) {
  return (
    <Modal open title={title} onClose={onClose}>
      <div className="-mx-5 -my-4">
        <ChoiceList
          hasCards={hasCards}
          onPick={(m) => {
            onClose()
            onPick(m)
          }}
        />
      </div>
    </Modal>
  )
}
