import { useState, type FormEvent } from 'react'
import { Alert, Button, Modal, SelectField, TextField } from '../../components/ui'
import { formatMonth, todayIso } from '../../lib/dates'
import { dbErrorMessage } from '../../lib/dbErrors'
import { useFeedback } from '../../components/feedback/FeedbackContext'
import MoneyInput from '../../components/MoneyInput'
import type { CreditCard, Transaction } from '../../types/database'
import { useAccounts } from '../accounts/api'
import {
  useCreateTransactions,
  useDeleteTransaction,
  useRestoreTransactions,
  useUpdateTransaction,
} from '../transactions/api'

interface Props {
  card: CreditCard
  invoiceMonth: string
  /** Valor sugerido para um pagamento novo (o que falta pagar) */
  suggestedCents?: number
  /** Pagamento existente, para editar ou excluir */
  payment?: Transaction | null
  onClose: () => void
}

/** Registra o pagamento (total ou parcial) de uma fatura, saindo de uma conta. */
export default function PaymentForm({ card, invoiceMonth, suggestedCents = 0, payment, onClose }: Props) {
  const accounts = useAccounts()
  const create = useCreateTransactions()
  const update = useUpdateTransaction()
  const remove = useDeleteTransaction()
  const restore = useRestoreTransactions()
  const { toast, confirm } = useFeedback()

  const activeAccounts = (accounts.data ?? []).filter((a) => !a.archived || a.id === payment?.account_id)
  const [amount, setAmount] = useState<number | null>(payment?.amount_cents ?? (suggestedCents || null))
  const [date, setDate] = useState(payment?.date ?? todayIso())
  const [accountId, setAccountId] = useState(
    payment?.account_id ?? card.payment_account_id ?? activeAccounts[0]?.id ?? '',
  )
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    const cents = amount
    if (!cents || cents <= 0) return setError('Informe um valor maior que zero.')
    if (!accountId) return setError('Escolha a conta de onde sai o pagamento.')

    const fields = {
      kind: 'card_payment' as const,
      description: `Fatura ${card.name}`,
      amount_cents: cents,
      date,
      paid: true,
      paid_on: date,
      account_id: accountId,
      transfer_account_id: null,
      credit_card_id: card.id,
      invoice_month: payment?.invoice_month ?? invoiceMonth,
      category_id: null,
      notes: null,
    }

    try {
      if (payment) await update.mutateAsync({ original: payment, changes: fields, scope: 'one' })
      else
        await create.mutateAsync([
          {
            ...fields,
            recurrence: 'none',
            recurrence_group_id: null,
            installment_number: null,
            installment_total: null,
          },
        ])
      onClose()
      toast(payment ? 'Pagamento atualizado' : 'Pagamento registrado')
    } catch (err) {
      setError(dbErrorMessage(err))
    }
  }

  async function handleDelete() {
    if (!payment) return
    const ok = await confirm({
      title: 'Excluir pagamento?',
      message: 'O valor volta a constar como devido na fatura.',
      confirmLabel: 'Excluir',
      tone: 'danger',
    })
    if (!ok) return
    try {
      const deleted = await remove.mutateAsync({ original: payment, scope: 'one' })
      onClose()
      toast('Pagamento excluído', {
        action: {
          label: 'Desfazer',
          onClick: () => restore.mutateAsync(deleted).then(() => toast('Exclusão desfeita')),
        },
      })
    } catch (err) {
      setError(dbErrorMessage(err))
    }
  }

  const busy = create.isPending || update.isPending || remove.isPending

  return (
    <Modal
      open
      title={`${payment ? 'Editar pagamento' : 'Pagar fatura'} · ${formatMonth(payment?.invoice_month ?? invoiceMonth)}`}
      onClose={onClose}

      footer={
        <Button type="submit" form="payment-form" className="w-full" disabled={busy}>
          {busy ? 'Salvando...' : payment ? 'Salvar' : 'Registrar pagamento'}
        </Button>
      }
    >
      <form id="payment-form" onSubmit={handleSubmit} className="flex flex-col gap-4">
        <p className="text-sm text-slate-600">
          Cartão <strong>{card.name}</strong>. O valor sai da conta escolhida e abate da fatura.
        </p>
        <MoneyInput
          id="pay-amount"
          label="Valor pago"
          required
          hint="Pode ser parcial."
          value={amount}
          onChange={setAmount}
        />
        <TextField
          id="pay-date"
          label="Data do pagamento"
          type="date"
          required
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />
        <SelectField
          id="pay-account"
          label="Pago com a conta"
          required
          value={accountId}
          onChange={(e) => setAccountId(e.target.value)}
        >
          <option value="" disabled>
            Escolha
          </option>
          {activeAccounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </SelectField>

        {error && <Alert tone="error">{error}</Alert>}

        {payment && (
          <Button type="button" variant="secondary" className="text-red-600" disabled={busy} onClick={handleDelete}>
            Excluir pagamento
          </Button>
        )}
      </form>
    </Modal>
  )
}
