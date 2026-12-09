import { useState, type FormEvent } from 'react'
import { Alert, Button, Modal, SelectField, TextField } from '../../components/ui'
import { formatMonth, todayIso } from '../../lib/dates'
import { dbErrorMessage } from '../../lib/dbErrors'
import { centsToInput, parseToCents } from '../../lib/money'
import type { CreditCard, Transaction } from '../../types/database'
import { useAccounts } from '../accounts/api'
import { useCreateTransactions, useDeleteTransaction, useUpdateTransaction } from '../transactions/api'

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

  const activeAccounts = (accounts.data ?? []).filter((a) => !a.archived || a.id === payment?.account_id)
  const [amount, setAmount] = useState(centsToInput(payment?.amount_cents ?? suggestedCents))
  const [date, setDate] = useState(payment?.date ?? todayIso())
  const [accountId, setAccountId] = useState(
    payment?.account_id ?? card.payment_account_id ?? activeAccounts[0]?.id ?? '',
  )
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    const cents = parseToCents(amount)
    if (!cents || cents <= 0) return setError('Informe um valor maior que zero.')
    if (!accountId) return setError('Escolha a conta de onde sai o pagamento.')

    const fields = {
      kind: 'card_payment' as const,
      description: `Fatura ${card.name}`,
      amount_cents: cents,
      date,
      paid: true,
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
          { ...fields, recurrence: 'none', recurrence_group_id: null, installment_number: null, installment_total: null },
        ])
      onClose()
    } catch (err) {
      setError(dbErrorMessage(err))
    }
  }

  async function handleDelete() {
    if (!payment || !window.confirm('Excluir este pagamento de fatura?')) return
    try {
      await remove.mutateAsync({ original: payment, scope: 'one' })
      onClose()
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
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <p className="text-sm text-slate-600">
          Cartão <strong>{card.name}</strong>. O valor sai da conta escolhida e abate da fatura.
        </p>
        <TextField
          id="pay-amount"
          label="Valor pago (R$)"
          inputMode="decimal"
          required
          hint="Pode ser parcial."
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
        />
        <TextField id="pay-date" label="Data do pagamento" type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
        <SelectField id="pay-account" label="Pago com a conta" required value={accountId} onChange={(e) => setAccountId(e.target.value)}>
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

        <Button type="submit" disabled={busy}>
          {busy ? 'Salvando...' : payment ? 'Salvar' : 'Registrar pagamento'}
        </Button>
        {payment && (
          <Button type="button" variant="secondary" className="text-red-600" disabled={busy} onClick={handleDelete}>
            Excluir pagamento
          </Button>
        )}
      </form>
    </Modal>
  )
}
