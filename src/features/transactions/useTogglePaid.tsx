import { useState, type ReactNode } from 'react'
import { useFeedback } from '../../components/feedback/FeedbackContext'
import { Button, Modal, TextField } from '../../components/ui'
import { formatShortDate, todayIso } from '../../lib/dates'
import { dbErrorMessage } from '../../lib/dbErrors'
import { formatCents } from '../../lib/money'
import type { Transaction } from '../../types/database'
import { useSetPaid } from './api'

/**
 * Marcar como pago sempre pergunta o dia do pagamento (hoje já preenchido).
 * Voltar para pendente é direto, com opção de desfazer.
 */
export function useTogglePaid(): { toggle: (t: Transaction) => void; dialog: ReactNode } {
  const setPaid = useSetPaid()
  const { toast } = useFeedback()
  const [asking, setAsking] = useState<Transaction | null>(null)

  function toggle(t: Transaction) {
    if (!t.paid) return setAsking(t)
    const previous = t.paid_on ?? t.date
    setPaid.mutate(
      { id: t.id, paid: false },
      {
        onSuccess: () =>
          toast(t.kind === 'income' ? 'Marcado como a receber' : 'Marcado como pendente', {
            action: { label: 'Desfazer', onClick: () => setPaid.mutate({ id: t.id, paid: true, paid_on: previous }) },
          }),
        onError: (err) => toast(dbErrorMessage(err), { tone: 'error' }),
      },
    )
  }

  const dialog = asking && (
    <PayDateDialog
      transaction={asking}
      saving={setPaid.isPending}
      onClose={() => setAsking(null)}
      onConfirm={(paidOn) =>
        setPaid.mutate(
          { id: asking.id, paid: true, paid_on: paidOn },
          {
            onSuccess: () => {
              setAsking(null)
              toast(`${asking.kind === 'income' ? 'Recebido' : 'Pago'} em ${formatShortDate(paidOn)}`)
            },
            onError: (err) => toast(dbErrorMessage(err), { tone: 'error' }),
          },
        )
      }
    />
  )

  return { toggle, dialog }
}

function PayDateDialog({
  transaction: t,
  saving,
  onClose,
  onConfirm,
}: {
  transaction: Transaction
  saving: boolean
  onClose: () => void
  onConfirm: (paidOn: string) => void
}) {
  const today = todayIso()
  const [day, setDay] = useState(today)
  const isIncome = t.kind === 'income'

  return (
    <Modal
      open
      title={isIncome ? 'Marcar como recebido' : 'Marcar como pago'}
      onClose={onClose}
      footer={
        <Button className="w-full" disabled={!day || saving} onClick={() => onConfirm(day)}>
          {saving ? 'Salvando...' : 'Confirmar'}
        </Button>
      }
    >
      <p className="mb-4 text-sm text-slate-600">
        <strong className="text-slate-900">{t.description}</strong> · {formatCents(t.amount_cents)} · lançado para{' '}
        {formatShortDate(t.date)}
      </p>
      <TextField
        id="pay-date"
        label={isIncome ? 'Dia do recebimento' : 'Dia do pagamento'}
        type="date"
        required
        value={day}
        max={today}
        onChange={(e) => setDay(e.target.value)}
        hint="O saldo muda neste dia. Orçamento e relatórios continuam na data do lançamento."
      />
      {t.date !== today && (
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            className={`rounded-full px-3 py-1.5 text-sm ring-1 ${day === today ? 'bg-brand-700 text-white ring-brand-700' : 'ring-slate-300'}`}
            onClick={() => setDay(today)}
          >
            Hoje
          </button>
          {t.date <= today && (
            <button
              className={`rounded-full px-3 py-1.5 text-sm ring-1 ${day === t.date ? 'bg-brand-700 text-white ring-brand-700' : 'ring-slate-300'}`}
              onClick={() => setDay(t.date)}
            >
              Na data do lançamento ({formatShortDate(t.date).slice(0, 5)})
            </button>
          )}
        </div>
      )}
    </Modal>
  )
}
