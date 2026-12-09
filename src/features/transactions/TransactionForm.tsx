import { useState, type FormEvent } from 'react'
import { Alert, Button, Modal, SegmentedControl, SelectField, TextField, Toggle } from '../../components/ui'
import { addMonths, formatMonth, todayIso } from '../../lib/dates'
import { dbErrorMessage } from '../../lib/dbErrors'
import MoneyInput from '../../components/MoneyInput'
import { formatCents } from '../../lib/money'
import type { NewTransaction, RecurrenceType, Transaction } from '../../types/database'
import { useAccounts } from '../accounts/api'
import { useCards } from '../cards/api'
import { invoiceMonthFor } from '../cards/invoice'
import { useCategories } from '../categories/api'
import { useFeedback } from '../../components/feedback/FeedbackContext'
import { CategoryPicker, ChipPicker, type SourceOption } from '../../components/pickers'
import {
  type SeriesScope,
  useCreateTransactions,
  useDeleteTransaction,
  useDescriptionHistory,
  useRestoreTransactions,
  useUpdateTransaction,
} from './api'
import { buildSeries, FIXED_MONTHS_AHEAD } from './series'
import { suggestDescriptions, type Suggestion } from './suggestions'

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

/** Origem do dinheiro: "acc:<id>" para conta ou "card:<id>" para cartão. */
type Source = string

interface Props {
  transaction: Transaction | null
  defaultDate: string
  /** Pré-seleciona um cartão (ex.: "Nova compra" na tela do cartão) */
  defaultCardId?: string
  onClose: () => void
}

export default function TransactionForm({ transaction, defaultDate, defaultCardId, onClose }: Props) {
  const accounts = useAccounts()
  const cards = useCards()
  const categories = useCategories()
  const create = useCreateTransactions()
  const update = useUpdateTransaction()
  const remove = useDeleteTransaction()
  const restore = useRestoreTransactions()
  const { toast, confirm } = useFeedback()

  const editing = !!transaction
  const activeAccounts = (accounts.data ?? []).filter(
    (a) => !a.archived || a.id === transaction?.account_id || a.id === transaction?.transfer_account_id,
  )
  const activeCards = (cards.data ?? []).filter((c) => !c.archived || c.id === transaction?.credit_card_id)

  const initialSource: Source = transaction?.credit_card_id
    ? `card:${transaction.credit_card_id}`
    : transaction?.account_id
      ? `acc:${transaction.account_id}`
      : defaultCardId
        ? `card:${defaultCardId}`
        : activeAccounts[0]
          ? `acc:${activeAccounts[0].id}`
          : ''

  const [kind, setKind] = useState<FormKind>(
    transaction?.kind === 'income' || transaction?.kind === 'transfer' ? transaction.kind : 'expense',
  )
  const [amount, setAmount] = useState<number | null>(transaction?.amount_cents ?? null)
  const [description, setDescription] = useState(transaction?.description ?? '')
  const [date, setDate] = useState(transaction?.date ?? defaultDate)
  const [source, setSource] = useState<Source>(initialSource)
  const [toAccountId, setToAccountId] = useState(transaction?.transfer_account_id ?? '')
  const [categoryId, setCategoryId] = useState(transaction?.category_id ?? '')
  const [paid, setPaid] = useState(transaction?.paid ?? true)
  /** Dia do pagamento; vazio = o mesmo dia do lançamento */
  const [paidOn, setPaidOn] = useState(
    transaction?.paid_on && transaction.paid_on !== transaction.date ? transaction.paid_on : '',
  )
  const [recurrence, setRecurrence] = useState<RecurrenceType>(transaction?.recurrence ?? 'none')
  const [installments, setInstallments] = useState('2')
  const [notes, setNotes] = useState(transaction?.notes ?? '')
  const [scope, setScope] = useState<SeriesScope>('one')
  /** Mês da fatura escolhido manualmente (null = calculado pela data) */
  const [invoiceOverride, setInvoiceOverride] = useState<string | null>(transaction?.invoice_month ?? null)
  const [error, setError] = useState<string | null>(null)

  const [sourceType, sourceId] = source.split(':') as ['acc' | 'card' | '', string]
  const card = sourceType === 'card' ? activeCards.find((c) => c.id === sourceId) : undefined
  const computedInvoice = card ? invoiceMonthFor(date, card) : null
  const invoiceMonth = card ? (invoiceOverride ?? computedInvoice) : null
  const invoiceChoices = computedInvoice
    ? [
        ...new Set([-1, 0, 1, 2].map((n) => addMonths(computedInvoice, n)).concat(invoiceMonth ? [invoiceMonth] : [])),
      ].sort()
    : []

  const inSeries = !!transaction?.recurrence_group_id
  // Sugestões de descrição a partir do histórico (só em lançamentos novos)
  const history = useDescriptionHistory()
  const [showSuggestions, setShowSuggestions] = useState(false)
  const categoryById = new Map((categories.data ?? []).map((c) => [c.id, c]))
  const suggestions = editing || kind === 'transfer' ? [] : suggestDescriptions(history.data ?? [], description, kind)

  function pickSuggestion(s: Suggestion) {
    setDescription(s.description)
    setShowSuggestions(false)
    const category = s.category_id ? categoryById.get(s.category_id) : undefined
    // Só preenche a categoria se o usuário ainda não escolheu uma
    if (!categoryId && category && !category.archived && category.kind === kind) setCategoryId(category.id)
  }

  const pickerCategories = (categories.data ?? []).filter(
    (c) => c.kind === kind && (!c.archived || c.id === transaction?.category_id),
  )

  const sourceOptions: SourceOption[] = [
    ...activeAccounts.map((a) => ({ value: `acc:${a.id}`, label: a.name, icon: '🏦', color: a.color })),
    ...(kind === 'transfer'
      ? []
      : activeCards.map((c) => ({ value: `card:${c.id}`, label: c.name, icon: '💳', color: c.color }))),
  ]

  const cents = amount
  const installmentCount = Number(installments)
  const installmentPreview =
    !editing && recurrence === 'installment' && cents && installmentCount >= 2
      ? `${installmentCount}x de ${formatCents(Math.trunc(cents / installmentCount))}`
      : null

  function changeKind(next: FormKind) {
    setKind(next)
    setCategoryId('')
    if (next === 'transfer' && sourceType === 'card') setSource(activeAccounts[0] ? `acc:${activeAccounts[0].id}` : '')
  }

  function changeSource(next: Source) {
    setSource(next)
    setInvoiceOverride(null)
  }

  function changeDate(next: string) {
    setDate(next)
    setInvoiceOverride(null)
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)

    if (!cents || cents <= 0) return setError('Informe um valor maior que zero. Ex.: 150,00')
    if (!sourceId) return setError(kind === 'transfer' ? 'Escolha a conta de origem.' : 'Escolha a conta ou o cartão.')
    if (kind === 'transfer' && (!toAccountId || toAccountId === sourceId))
      return setError('Escolha uma conta de destino diferente da origem.')
    if (!editing && recurrence === 'installment' && !(installmentCount >= 2 && installmentCount <= 120))
      return setError('O parcelamento deve ter entre 2 e 120 parcelas.')

    const onCard = sourceType === 'card'
    const fields = {
      kind,
      description: description.trim() || (kind === 'transfer' ? 'Transferência' : ''),
      amount_cents: cents,
      date,
      // Compras no cartão não são "pagas" uma a uma: quem paga é a fatura.
      paid: onCard ? true : paid,
      paid_on: onCard ? date : paid ? paidOn || date : null,
      account_id: onCard ? null : sourceId,
      transfer_account_id: kind === 'transfer' ? toAccountId : null,
      credit_card_id: onCard ? sourceId : null,
      invoice_month: onCard ? invoiceMonth : null,
      category_id: kind === 'transfer' ? null : categoryId || null,
      notes: notes.trim() || null,
    } satisfies Partial<NewTransaction>

    if (!fields.description) return setError('Informe uma descrição.')

    try {
      if (editing) {
        await update.mutateAsync({ original: transaction, changes: fields, scope })
        toast(scope === 'future' && inSeries ? 'Lançamento e próximos atualizados' : 'Lançamento atualizado')
      } else {
        const rows = buildSeries({ base: fields, recurrence, installments: installmentCount })
        await create.mutateAsync(rows)
        toast(rows.length > 1 ? `${rows.length} lançamentos criados` : 'Lançamento salvo')
      }
      onClose()
    } catch (err) {
      setError(dbErrorMessage(err))
    }
  }

  async function handleDelete() {
    if (!transaction) return
    const answer = await confirm({
      title: 'Excluir lançamento?',
      message: inSeries ? 'Este lançamento faz parte de uma série.' : `"${transaction.description}"`,
      confirmLabel: 'Excluir',
      tone: 'danger',
      choices: inSeries
        ? [
            { value: 'one', label: 'Só este' },
            { value: 'future', label: 'Este e os próximos' },
          ]
        : undefined,
    })
    if (!answer) return
    const deleteScope: SeriesScope = answer === 'future' ? 'future' : 'one'
    try {
      const deleted = await remove.mutateAsync({ original: transaction, scope: deleteScope })
      onClose()
      toast(deleted.length > 1 ? `${deleted.length} lançamentos excluídos` : 'Lançamento excluído', {
        action: {
          label: 'Desfazer',
          onClick: async () => {
            try {
              await restore.mutateAsync(deleted)
              toast('Exclusão desfeita')
            } catch (err) {
              toast(dbErrorMessage(err), { tone: 'error' })
            }
          },
        },
      })
    } catch (err) {
      setError(dbErrorMessage(err))
    }
  }

  const busy = create.isPending || update.isPending || remove.isPending
  // Trocar a conta ou o cartão de uma série já criada desalinharia as faturas e os saldos.
  const lockSource = editing && inSeries

  return (
    <Modal
      open
      title={editing ? 'Editar lançamento' : 'Novo lançamento'}
      onClose={onClose}
      footer={
        <Button type="submit" form="transaction-form" className="w-full" disabled={busy}>
          {busy ? 'Salvando...' : 'Salvar'}
        </Button>
      }
    >
      <form id="transaction-form" onSubmit={handleSubmit} className="flex flex-col gap-4">
        {!editing && <SegmentedControl label="Tipo" value={kind} options={KIND_OPTIONS} onChange={changeKind} />}

        <MoneyInput
          id="tx-amount"
          label={!editing && recurrence === 'installment' ? 'Valor total' : 'Valor'}
          required
          autoFocus={!editing}
          hint={installmentPreview ?? undefined}
          value={amount}
          onChange={setAmount}
        />
        <div className="relative">
          <TextField
            id="tx-description"
            label="Descrição"
            maxLength={120}
            required={kind !== 'transfer'}
            autoComplete="off"
            placeholder={kind === 'transfer' ? 'Transferência' : 'Ex.: Feira do mês'}
            value={description}
            onChange={(e) => {
              setDescription(e.target.value)
              setShowSuggestions(true)
            }}
            onFocus={() => setShowSuggestions(true)}
            onBlur={() => setShowSuggestions(false)}
            aria-autocomplete="list"
            aria-controls="tx-description-suggestions"
          />
          {showSuggestions && suggestions.length > 0 && (
            <ul
              id="tx-description-suggestions"
              role="listbox"
              aria-label="Sugestões de descrição"
              className="absolute inset-x-0 top-full z-10 mt-1 overflow-hidden rounded-xl bg-white shadow-lg ring-1 ring-slate-200"
            >
              {suggestions.map((s) => {
                const category = s.category_id ? categoryById.get(s.category_id) : undefined
                return (
                  <li key={s.description} role="option" aria-selected="false">
                    <button
                      type="button"
                      // onMouseDown evita que o campo perca o foco antes do clique
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => pickSuggestion(s)}
                      className="flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-slate-50"
                    >
                      <span className="min-w-0 flex-1 truncate text-sm">{s.description}</span>
                      {category && (
                        <span className="shrink-0 text-xs text-slate-500">
                          {category.icon} {category.name}
                        </span>
                      )}
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
        <TextField
          id="tx-date"
          label="Data"
          type="date"
          required
          value={date}
          onChange={(e) => changeDate(e.target.value)}
        />

        <ChipPicker
          label={kind === 'transfer' ? 'De (conta de origem)' : kind === 'income' ? 'Recebido em' : 'Pago com'}
          options={sourceOptions}
          value={source}
          onChange={changeSource}
          disabled={lockSource}
          hint={lockSource ? 'Em lançamentos de uma série, a conta ou o cartão não pode ser trocado.' : undefined}
        />

        {card && invoiceMonth && (
          <SelectField
            id="tx-invoice"
            label={recurrence === 'installment' && !editing ? 'Fatura da 1ª parcela' : 'Fatura'}
            value={invoiceMonth}
            onChange={(e) => setInvoiceOverride(e.target.value === computedInvoice ? null : e.target.value)}
          >
            {invoiceChoices.map((m) => (
              <option key={m} value={m}>
                {formatMonth(m)}
                {m === computedInvoice ? ' (pela data da compra)' : ''}
              </option>
            ))}
          </SelectField>
        )}

        {kind === 'transfer' ? (
          <ChipPicker
            label="Para (conta de destino)"
            options={sourceOptions
              .filter((o) => o.value.startsWith('acc:') && o.value !== source)
              .map((o) => ({ ...o, value: o.value.slice(4) }))}
            value={toAccountId}
            onChange={setToAccountId}
          />
        ) : (
          <CategoryPicker label="Categoria" categories={pickerCategories} value={categoryId} onChange={setCategoryId} />
        )}

        {!card && (
          <>
            <Toggle
              id="tx-paid"
              label={kind === 'income' ? 'Recebido' : kind === 'transfer' ? 'Realizada' : 'Pago'}
              checked={paid}
              onChange={(value) => {
                setPaid(value)
                // Ao marcar agora algo que estava pendente, sugere hoje como dia do pagamento
                if (value && transaction && !transaction.paid && todayIso() !== date) setPaidOn(todayIso())
              }}
            />
            {paid &&
              kind !== 'transfer' &&
              (paidOn ? (
                <TextField
                  id="tx-paid-on"
                  label={kind === 'income' ? 'Dia do recebimento' : 'Dia do pagamento'}
                  type="date"
                  required
                  value={paidOn}
                  onChange={(e) => setPaidOn(e.target.value)}
                  hint="Conta no saldo neste dia. Orçamento e relatórios usam a data do lançamento."
                />
              ) : (
                <button
                  type="button"
                  className="-mt-2 self-start text-sm font-semibold text-brand-700"
                  onClick={() => setPaidOn(todayIso())}
                >
                  {kind === 'income' ? 'Recebido em outro dia?' : 'Pago em outro dia?'}
                </button>
              ))}
          </>
        )}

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
                hint={card ? 'Cada parcela entra numa fatura, começando pela escolhida acima.' : undefined}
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
                Descrição, categoria e observação passam para os próximos.
                {transaction.recurrence === 'fixed' ? ' O valor também.' : ' O valor de cada parcela não muda.'}
              </p>
            )}
          </div>
        )}

        {error && <Alert tone="error">{error}</Alert>}

        {editing && (
          <Button type="button" variant="secondary" className="text-red-600" disabled={busy} onClick={handleDelete}>
            Excluir
          </Button>
        )}
      </form>
    </Modal>
  )
}
