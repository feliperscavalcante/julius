import { useState, type FormEvent } from 'react'
import { Alert, Button, Modal, SegmentedControl, SelectField, TextField, Toggle } from '../../components/ui'
import { dbErrorMessage } from '../../lib/dbErrors'
import { centsToInput, formatCents, parseToCents } from '../../lib/money'
import type { NewTransaction, RecurrenceType, Transaction } from '../../types/database'
import { useAccounts } from '../accounts/api'
import { categoryLabel, useCategories } from '../categories/api'
import { useCreateTransactions, useDeleteTransaction, useUpdateTransaction, type SeriesScope } from './api'
import { buildSeries, FIXED_MONTHS_AHEAD } from './series'

type FormKind = 'expense' | 'income' | 'transfer'

const KIND_OPTIONS: { value: FormKind; label: string }[] = [
  { value: 'expense', label: 'Despesa' },
  { value: 'income', label: 'Receita' },
  { value: 'transfer', label: 'Transferência' },
]

const SCOPE_OPTIONS: { value: SeriesScope; label: string }[] = [
  { value: 'one', label: 'Só este' },
  { value: 'future', label: 'Este e os próximos' },
]

interface Props {
  transaction: Transaction | null
  defaultDate: string
  onClose: () => void
}

export default function TransactionForm({ transaction, defaultDate, onClose }: Props) {
  const accounts = useAccounts()
  const categories = useCategories()
  const create = useCreateTransactions()
  const update = useUpdateTransaction()
  const remove = useDeleteTransaction()

  const editing = !!transaction
  const activeAccounts = (accounts.data ?? []).filter((a) => !a.archived || a.id === transaction?.account_id)

  const [kind, setKind] = useState<FormKind>(
    transaction?.kind === 'income' || transaction?.kind === 'transfer' ? transaction.kind : 'expense',
  )
  const [amount, setAmount] = useState(transaction ? centsToInput(transaction.amount_cents) : '')
  const [description, setDescription] = useState(transaction?.description ?? '')
  const [date, setDate] = useState(transaction?.date ?? defaultDate)
  const [accountId, setAccountId] = useState(transaction?.account_id ?? activeAccounts[0]?.id ?? '')
  const [toAccountId, setToAccountId] = useState(transaction?.transfer_account_id ?? '')
  const [categoryId, setCategoryId] = useState(transaction?.category_id ?? '')
  const [paid, setPaid] = useState(transaction?.paid ?? true)
  const [recurrence, setRecurrence] = useState<RecurrenceType>(transaction?.recurrence ?? 'none')
  const [installments, setInstallments] = useState('2')
  const [notes, setNotes] = useState(transaction?.notes ?? '')
  const [scope, setScope] = useState<SeriesScope>('one')
  const [error, setError] = useState<string | null>(null)

  const inSeries = !!transaction?.recurrence_group_id
  const categoryOptions = (categories.data ?? [])
    .filter((c) => c.kind === kind && (!c.archived || c.id === transaction?.category_id))
    .map((c) => ({ id: c.id, label: categoryLabel(c, categories.data ?? []) }))
    .sort((a, b) => a.label.localeCompare(b.label, 'pt-BR'))

  const cents = parseToCents(amount)
  const installmentCount = Number(installments)
  const installmentPreview =
    !editing && recurrence === 'installment' && cents && installmentCount >= 2
      ? `${installmentCount}x de ${formatCents(Math.trunc(cents / installmentCount))}`
      : null

  function changeKind(next: FormKind) {
    setKind(next)
    setCategoryId('')
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)

    if (!cents || cents <= 0) return setError('Informe um valor maior que zero. Ex.: 150,00')
    if (!accountId) return setError('Escolha a conta.')
    if (kind === 'transfer' && (!toAccountId || toAccountId === accountId))
      return setError('Escolha uma conta de destino diferente da origem.')
    if (!editing && recurrence === 'installment' && !(installmentCount >= 2 && installmentCount <= 120))
      return setError('O parcelamento deve ter entre 2 e 120 parcelas.')

    const fields = {
      kind,
      description: description.trim() || (kind === 'transfer' ? 'Transferência' : ''),
      amount_cents: cents,
      date,
      paid,
      account_id: accountId,
      transfer_account_id: kind === 'transfer' ? toAccountId : null,
      credit_card_id: null,
      invoice_month: null,
      category_id: kind === 'transfer' ? null : categoryId || null,
      notes: notes.trim() || null,
    } satisfies Partial<NewTransaction>

    if (!fields.description) return setError('Informe uma descrição.')

    try {
      if (editing) {
        await update.mutateAsync({ original: transaction, changes: fields, scope })
      } else {
        await create.mutateAsync(buildSeries({ base: fields, recurrence, installments: installmentCount }))
      }
      onClose()
    } catch (err) {
      setError(dbErrorMessage(err))
    }
  }

  async function handleDelete() {
    if (!transaction) return
    const what = inSeries && scope === 'future' ? 'este lançamento e os próximos da série' : 'este lançamento'
    if (!window.confirm(`Excluir ${what}?`)) return
    try {
      await remove.mutateAsync({ original: transaction, scope })
      onClose()
    } catch (err) {
      setError(dbErrorMessage(err))
    }
  }

  const busy = create.isPending || update.isPending || remove.isPending

  return (
    <Modal open title={editing ? 'Editar lançamento' : 'Novo lançamento'} onClose={onClose}>
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        {!editing && <SegmentedControl label="Tipo" value={kind} options={KIND_OPTIONS} onChange={changeKind} />}

        <TextField
          id="tx-amount"
          label={!editing && recurrence === 'installment' ? 'Valor total (R$)' : 'Valor (R$)'}
          inputMode="decimal"
          placeholder="0,00"
          required
          autoFocus={!editing}
          hint={installmentPreview ?? undefined}
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
        />
        <TextField
          id="tx-description"
          label="Descrição"
          maxLength={120}
          required={kind !== 'transfer'}
          placeholder={kind === 'transfer' ? 'Transferência' : 'Ex.: Feira do mês'}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
        <TextField id="tx-date" label="Data" type="date" required value={date} onChange={(e) => setDate(e.target.value)} />

        <SelectField
          id="tx-account"
          label={kind === 'transfer' ? 'De (conta de origem)' : 'Conta'}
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

        {kind === 'transfer' ? (
          <SelectField
            id="tx-to-account"
            label="Para (conta de destino)"
            required
            value={toAccountId}
            onChange={(e) => setToAccountId(e.target.value)}
          >
            <option value="" disabled>
              Escolha
            </option>
            {activeAccounts
              .filter((a) => a.id !== accountId)
              .map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
          </SelectField>
        ) : (
          <SelectField id="tx-category" label="Categoria" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
            <option value="">Sem categoria</option>
            {categoryOptions.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </SelectField>
        )}

        <Toggle
          id="tx-paid"
          label={kind === 'income' ? 'Recebido' : kind === 'transfer' ? 'Realizada' : 'Pago'}
          checked={paid}
          onChange={setPaid}
        />

        {!editing && (
          <>
            <SelectField
              id="tx-recurrence"
              label="Repetição"
              value={recurrence}
              onChange={(e) => setRecurrence(e.target.value as RecurrenceType)}
            >
              <option value="none">Não se repete</option>
              <option value="fixed">Fixo mensal (gera {FIXED_MONTHS_AHEAD} meses)</option>
              <option value="installment">Parcelado</option>
            </SelectField>
            {recurrence === 'installment' && (
              <TextField
                id="tx-installments"
                label="Número de parcelas"
                type="number"
                inputMode="numeric"
                min={2}
                max={120}
                value={installments}
                onChange={(e) => setInstallments(e.target.value)}
              />
            )}
          </>
        )}

        <TextField
          id="tx-notes"
          label="Observação (opcional)"
          maxLength={500}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />

        {editing && inSeries && (
          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-medium text-slate-700">
              Aplicar a
              {transaction.recurrence === 'installment' &&
                ` (parcela ${transaction.installment_number} de ${transaction.installment_total})`}
            </span>
            <SegmentedControl label="Aplicar a" value={scope} options={SCOPE_OPTIONS} onChange={setScope} />
            {scope === 'future' && (
              <p className="text-xs text-slate-500">
                Descrição, categoria, conta e observação passam para os próximos.
                {transaction.recurrence === 'fixed' ? ' O valor também.' : ' O valor de cada parcela não muda.'}
              </p>
            )}
          </div>
        )}

        {error && <Alert tone="error">{error}</Alert>}

        <Button type="submit" disabled={busy}>
          {busy ? 'Salvando...' : 'Salvar'}
        </Button>
        {editing && (
          <Button type="button" variant="secondary" className="text-red-600" disabled={busy} onClick={handleDelete}>
            Excluir
          </Button>
        )}
      </form>
    </Modal>
  )
}
