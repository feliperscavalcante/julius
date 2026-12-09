import {
  AlignLeft,
  ArrowDownUp,
  CalendarDays,
  CalendarCheck,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  CircleDollarSign,
  NotebookPen,
  Repeat,
  Trash2,
  X,
} from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useFeedback } from '../../components/feedback/FeedbackContext'
import MoneyInput from '../../components/MoneyInput'
import { CategorySheet, OptionSheet, type SourceOption } from '../../components/pickers'
import { Alert, ColorDot, isTopDialog, SegmentedControl, Toggle } from '../../components/ui'
import { addDays, addMonths, formatMonth, formatShortDate, todayIso } from '../../lib/dates'
import { useBackToClose } from '../../lib/backButton'
import { dbErrorMessage } from '../../lib/dbErrors'
import { formatCents } from '../../lib/money'
import type { NewTransaction, RecurrenceType, Transaction } from '../../types/database'
import { useAccounts } from '../accounts/api'
import { useCards } from '../cards/api'
import { invoiceMonthFor } from '../cards/invoice'
import { categoryLabel, useCategories } from '../categories/api'
import {
  type SeriesScope,
  useCreateTransactions,
  useDeleteTransaction,
  useDescriptionHistory,
  useRestoreTransactions,
  useUpdateTransaction,
} from './api'
import { MODE_META, modeOf, type TxMode } from './modes'
import { buildSeries, FIXED_MONTHS_AHEAD } from './series'
import { suggestDescriptions, type Suggestion } from './suggestions'

const SCOPE_OPTIONS: { value: SeriesScope; label: string }[] = [
  { value: 'one', label: 'Só este' },
  { value: 'future', label: 'Este e os próximos' },
]

const MODE_OPTIONS: { value: TxMode; label: string }[] = [
  { value: 'expense', label: 'Despesa' },
  { value: 'income', label: 'Receita' },
  { value: 'transfer', label: 'Transf.' },
  { value: 'card', label: 'Cartão' },
]

interface Props {
  transaction: Transaction | null
  defaultDate: string
  /** Tipo escolhido no botão "+" (lançamento novo) */
  defaultMode?: TxMode
  /** Pré-seleciona um cartão (ex.: "Nova compra" na tela do cartão) */
  defaultCardId?: string
  onClose: () => void
}

/** "Hoje", "Ontem", "Amanhã" ou a data por extenso curto. */
function friendlyDate(iso: string): string {
  const today = todayIso()
  if (iso === today) return 'Hoje'
  if (iso === addDays(today, -1)) return 'Ontem'
  if (iso === addDays(today, 1)) return 'Amanhã'
  return formatShortDate(iso)
}

export default function TransactionForm({ transaction, defaultDate, defaultMode, defaultCardId, onClose }: Props) {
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

  const [mode, setMode] = useState<TxMode>(
    transaction ? modeOf(transaction) : (defaultMode ?? (defaultCardId ? 'card' : 'expense')),
  )
  const [amount, setAmount] = useState<number | null>(transaction?.amount_cents ?? null)
  const [description, setDescription] = useState(transaction?.description ?? '')
  const [date, setDate] = useState(transaction?.date ?? defaultDate)
  const [accountId, setAccountId] = useState(transaction?.account_id ?? activeAccounts[0]?.id ?? '')
  const [cardId, setCardId] = useState(transaction?.credit_card_id ?? defaultCardId ?? activeCards[0]?.id ?? '')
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
  const [moreOpen, setMoreOpen] = useState(!!transaction?.notes)
  const [sheet, setSheet] = useState<'category' | 'account' | 'to' | 'card' | null>(null)

  const meta = MODE_META[mode]
  const onCard = mode === 'card'
  const kind: 'expense' | 'income' | 'transfer' = mode === 'card' ? 'expense' : mode
  const card = onCard ? activeCards.find((c) => c.id === cardId) : undefined
  const computedInvoice = card ? invoiceMonthFor(date, card) : null
  const invoiceMonth = card ? (invoiceOverride ?? computedInvoice) : null

  const inSeries = !!transaction?.recurrence_group_id
  // Trocar a conta ou o cartão de uma série já criada desalinharia as faturas e os saldos.
  const lockSource = editing && inSeries

  // Sugestões de descrição a partir do histórico (só em lançamentos novos)
  const history = useDescriptionHistory()
  const [showSuggestions, setShowSuggestions] = useState(false)
  const allCategories = categories.data ?? []
  const categoryById = new Map(allCategories.map((c) => [c.id, c]))
  const suggestions = editing || kind === 'transfer' ? [] : suggestDescriptions(history.data ?? [], description, kind)

  function pickSuggestion(s: Suggestion) {
    setDescription(s.description)
    setShowSuggestions(false)
    const category = s.category_id ? categoryById.get(s.category_id) : undefined
    // Só preenche a categoria se o usuário ainda não escolheu uma
    if (!categoryId && category && !category.archived && category.kind === kind) setCategoryId(category.id)
  }

  const pickerCategories = allCategories.filter(
    (c) => c.kind === kind && (!c.archived || c.id === transaction?.category_id),
  )
  const selectedCategory = categoryId ? categoryById.get(categoryId) : undefined
  const selectedAccount = activeAccounts.find((a) => a.id === accountId)
  const selectedTo = activeAccounts.find((a) => a.id === toAccountId)

  const accountOptions: SourceOption[] = activeAccounts.map((a) => ({
    value: a.id,
    label: a.name,
    icon: '🏦',
    color: a.color,
  }))
  const cardOptions: SourceOption[] = activeCards.map((c) => ({
    value: c.id,
    label: c.name,
    icon: '💳',
    color: c.color,
  }))

  const installmentCount = Number(installments)
  const installmentPreview =
    !editing && recurrence === 'installment' && amount && installmentCount >= 2
      ? `${installmentCount}x de ${formatCents(Math.trunc(amount / installmentCount))}`
      : null

  function changeMode(next: TxMode) {
    if (next === mode) return
    const nextKind = next === 'card' ? 'expense' : next
    if (nextKind !== kind) setCategoryId('')
    setMode(next)
    setInvoiceOverride(null)
  }

  function changeDate(next: string) {
    if (!next) return
    setDate(next)
    setInvoiceOverride(null)
  }

  function shiftInvoice(delta: number) {
    if (!invoiceMonth || !computedInvoice) return
    const next = addMonths(invoiceMonth, delta)
    setInvoiceOverride(next === computedInvoice ? null : next)
  }

  function swapAccounts() {
    if (!toAccountId) return
    setToAccountId(accountId)
    setAccountId(toAccountId)
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)

    const sourceId = onCard ? cardId : accountId
    if (!amount || amount <= 0) return setError('Informe um valor maior que zero. Ex.: 150,00')
    if (!sourceId) return setError(onCard ? 'Escolha o cartão.' : 'Escolha a conta.')
    if (kind === 'transfer' && (!toAccountId || toAccountId === accountId))
      return setError('Escolha uma conta de destino diferente da origem.')
    if (!editing && recurrence === 'installment' && !(installmentCount >= 2 && installmentCount <= 120))
      return setError('O parcelamento deve ter entre 2 e 120 parcelas.')

    const fields = {
      kind,
      description: description.trim() || (kind === 'transfer' ? 'Transferência' : ''),
      amount_cents: amount,
      date,
      // Compras no cartão não são "pagas" uma a uma: quem paga é a fatura.
      paid: onCard ? true : paid,
      paid_on: onCard ? date : paid ? paidOn || date : null,
      account_id: onCard ? null : accountId,
      transfer_account_id: kind === 'transfer' ? toAccountId : null,
      credit_card_id: onCard ? cardId : null,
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
  const title = editing ? `Editar ${meta.title}` : `Nova ${meta.title}`
  const paidLabel = kind === 'income' ? 'Recebida' : kind === 'transfer' ? 'Realizada' : 'Paga'
  const showPaidOnRow = !onCard && paid && kind !== 'transfer'

  const paidOnRow = (
    <DateRow
      id="tx-paid-on"
      icon={<CalendarCheck size={22} aria-hidden="true" />}
      label={kind === 'income' ? 'Dia do recebimento' : 'Dia do pagamento'}
      value={paidOn || date}
      onChange={(v) => setPaidOn(v === date ? '' : v)}
      hint="Conta no saldo neste dia. Orçamento e relatórios usam a data do lançamento."
    />
  )

  return (
    <FormSheet title={title} subtitle={meta.subtitle} onClose={onClose}>
      <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
        {/* Cabeçalho: fechar, título e Salvar na cor do tipo (o teclado nunca cobre) */}
        <header className="flex items-center gap-2 border-b border-slate-100 px-2 py-2 pt-[max(0.5rem,env(safe-area-inset-top))] sm:pt-2">
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="rounded-full p-2.5 text-slate-500 hover:bg-slate-100"
          >
            <X size={22} aria-hidden="true" />
          </button>
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-lg font-semibold">{title}</h2>
            {meta.subtitle && <p className="-mt-0.5 text-xs text-slate-500">{meta.subtitle}</p>}
          </div>
          <button
            type="submit"
            disabled={busy}
            className={`h-10 rounded-full px-5 text-sm font-semibold transition hover:brightness-110 disabled:opacity-60 ${meta.solid}`}
          >
            {busy ? 'Salvando...' : 'Salvar'}
          </button>
        </header>

        <div className="flex-1 overflow-y-auto pb-[max(1.5rem,env(safe-area-inset-bottom))]">
          {error && (
            <div className="px-4 pt-3">
              <Alert tone="error">{error}</Alert>
            </div>
          )}

          {/* Trocar o tipo: ao editar (corrigir engano) ou quando o tipo não veio do botão "+" */}
          {(editing || (!defaultMode && !defaultCardId)) && (
            <div className="border-b border-slate-100 px-4 py-3">
              <SegmentedControl label="Tipo" value={mode} options={MODE_OPTIONS} onChange={changeMode} />
            </div>
          )}

          {/* Descrição */}
          <Row icon={<AlignLeft size={22} aria-hidden="true" />}>
            <div className="relative min-w-0 flex-1">
              <label htmlFor="tx-description" className="sr-only">
                Descrição
              </label>
              <input
                id="tx-description"
                maxLength={120}
                required={kind !== 'transfer'}
                autoComplete="off"
                placeholder={kind === 'transfer' ? 'Descrição (opcional)' : 'Descrição'}
                value={description}
                onChange={(e) => {
                  setDescription(e.target.value)
                  setShowSuggestions(true)
                }}
                onFocus={() => setShowSuggestions(true)}
                onBlur={() => setShowSuggestions(false)}
                aria-autocomplete="list"
                aria-controls="tx-description-suggestions"
                className="w-full bg-transparent py-1 text-base text-slate-900 outline-none placeholder:text-slate-400"
              />
              {showSuggestions && suggestions.length > 0 && (
                <ul
                  id="tx-description-suggestions"
                  role="listbox"
                  aria-label="Sugestões de descrição"
                  className="absolute inset-x-0 top-full z-10 mt-2 overflow-hidden rounded-xl bg-white shadow-lg ring-1 ring-slate-200"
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
          </Row>

          {/* Valor */}
          <Row icon={<CircleDollarSign size={22} aria-hidden="true" />}>
            <MoneyInput
              id="tx-amount"
              variant="bare"
              label={!editing && recurrence === 'installment' ? 'Valor total' : 'Valor'}
              required
              hint={
                installmentPreview ?? (!editing && recurrence === 'installment' ? 'Valor total da compra' : undefined)
              }
              value={amount}
              onChange={setAmount}
            />
          </Row>

          {/* Repetição (só ao criar) */}
          {!editing && (
            <Row icon={<Repeat size={22} aria-hidden="true" />}>
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <div className="relative min-w-0 flex-1">
                  <label htmlFor="tx-recurrence" className="block text-xs text-slate-500">
                    Repetição
                  </label>
                  <select
                    id="tx-recurrence"
                    value={recurrence}
                    onChange={(e) => setRecurrence(e.target.value as RecurrenceType)}
                    className="w-full appearance-none bg-transparent pr-6 text-base text-slate-900 outline-none"
                  >
                    <option value="none">Não se repete</option>
                    <option value="fixed">Fixa mensal ({FIXED_MONTHS_AHEAD} meses)</option>
                    <option value="installment">Parcelada</option>
                  </select>
                  <ChevronDown
                    size={18}
                    aria-hidden="true"
                    className="pointer-events-none absolute right-0 bottom-1 text-slate-400"
                  />
                </div>
                {recurrence === 'installment' && (
                  <div className="flex shrink-0 items-center gap-1">
                    <label htmlFor="tx-installments" className="sr-only">
                      Número de parcelas
                    </label>
                    <input
                      id="tx-installments"
                      type="number"
                      inputMode="numeric"
                      min={2}
                      max={120}
                      value={installments}
                      onChange={(e) => setInstallments(e.target.value)}
                      className="h-10 w-16 rounded-lg border border-slate-300 bg-white text-center tabular-nums outline-none focus:border-brand-600"
                    />
                    <span className="text-sm text-slate-500">parcelas</span>
                  </div>
                )}
              </div>
            </Row>
          )}

          {/* Data */}
          <DateRow
            id="tx-date"
            icon={<CalendarDays size={22} aria-hidden="true" />}
            label={onCard ? 'Data da compra' : 'Data'}
            value={date}
            onChange={changeDate}
          />

          {/* Pago / Recebida */}
          {!onCard && (
            <Row icon={<CircleCheck size={22} aria-hidden="true" className={paid ? meta.text : ''} />}>
              <div className="min-w-0 flex-1">
                <Toggle
                  id="tx-paid"
                  label={paidLabel}
                  labelClass="text-base text-slate-900"
                  onClass={meta.toggle}
                  checked={paid}
                  onChange={(value) => {
                    setPaid(value)
                    // Ao marcar agora algo que estava pendente, sugere hoje como dia do pagamento
                    if (value && transaction && !transaction.paid && todayIso() !== date) setPaidOn(todayIso())
                  }}
                />
              </div>
            </Row>
          )}
          {showPaidOnRow && paidOn && paidOnRow}

          {/* Cartão e fatura */}
          {onCard && (
            <>
              <PickRow
                label="Cartão de crédito"
                color={card?.color}
                icon="💳"
                text={card?.name ?? 'Escolher cartão'}
                disabled={lockSource}
                onClick={() => setSheet('card')}
              />
              {invoiceMonth && (
                <Row icon={<CalendarDays size={22} aria-hidden="true" />}>
                  <span className="flex-1 text-base">
                    {recurrence === 'installment' && !editing ? 'Fatura da 1ª parcela' : 'Fatura'}
                  </span>
                  <button
                    type="button"
                    aria-label="Fatura anterior"
                    onClick={() => shiftInvoice(-1)}
                    className="rounded-full p-2 text-slate-600 hover:bg-slate-100"
                  >
                    <ChevronLeft size={20} aria-hidden="true" />
                  </button>
                  <span className="w-36 text-center text-sm font-medium" aria-live="polite">
                    {formatMonth(invoiceMonth)}
                  </span>
                  <button
                    type="button"
                    aria-label="Próxima fatura"
                    onClick={() => shiftInvoice(1)}
                    className="rounded-full p-2 text-slate-600 hover:bg-slate-100"
                  >
                    <ChevronRight size={20} aria-hidden="true" />
                  </button>
                </Row>
              )}
            </>
          )}

          {/* Categoria */}
          {kind !== 'transfer' && (
            <PickRow
              label="Categoria"
              color={selectedCategory?.color ?? '#94a3b8'}
              icon={selectedCategory?.icon ?? '🏷️'}
              text={selectedCategory ? categoryLabel(selectedCategory, allCategories) : 'Escolher categoria'}
              muted={!selectedCategory}
              onClick={() => setSheet('category')}
            />
          )}

          {/* Conta (ou origem e destino da transferência) */}
          {!onCard && (
            <PickRow
              label={kind === 'transfer' ? 'De' : kind === 'income' ? 'Recebida em' : 'Conta'}
              color={selectedAccount?.color}
              icon="🏦"
              text={selectedAccount?.name ?? 'Escolher conta'}
              muted={!selectedAccount}
              disabled={lockSource}
              onClick={() => setSheet('account')}
              hint={lockSource ? 'Em lançamentos de uma série, a conta não pode ser trocada.' : undefined}
            />
          )}
          {kind === 'transfer' && (
            <>
              <div className="flex justify-end px-4">
                <button
                  type="button"
                  onClick={swapAccounts}
                  aria-label="Inverter origem e destino"
                  className={`-my-3 rounded-full bg-white p-2 ring-1 ring-slate-200 ${meta.text}`}
                >
                  <ArrowDownUp size={18} aria-hidden="true" />
                </button>
              </div>
              <PickRow
                label="Para"
                color={selectedTo?.color}
                icon="🏦"
                text={selectedTo?.name ?? 'Escolher conta de destino'}
                muted={!selectedTo}
                onClick={() => setSheet('to')}
              />
            </>
          )}

          {/* Edição de série: onde aplicar */}
          {editing && inSeries && (
            <div className="flex flex-col gap-1.5 border-b border-slate-100 px-4 py-3">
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

          {/* Mais informações */}
          <button
            type="button"
            onClick={() => setMoreOpen((v) => !v)}
            aria-expanded={moreOpen}
            className={`mx-auto mt-3 flex items-center gap-1 px-4 py-2 text-sm font-semibold ${meta.text}`}
          >
            {moreOpen ? 'Menos informações' : 'Mais informações'}
            <ChevronDown size={18} aria-hidden="true" className={`transition ${moreOpen ? 'rotate-180' : ''}`} />
          </button>
          {moreOpen && (
            <div className="border-t border-slate-100">
              {showPaidOnRow && !paidOn && paidOnRow}
              <Row icon={<NotebookPen size={22} aria-hidden="true" />} align="start">
                <label htmlFor="tx-notes" className="sr-only">
                  Observação
                </label>
                <textarea
                  id="tx-notes"
                  maxLength={500}
                  rows={2}
                  placeholder="Observação"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="min-w-0 flex-1 resize-none bg-transparent py-1 text-base outline-none placeholder:text-slate-400"
                />
              </Row>
            </div>
          )}

          {editing && (
            <div className="px-4 pt-4">
              <button
                type="button"
                disabled={busy}
                onClick={handleDelete}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-xl text-sm font-semibold text-red-600 ring-1 ring-slate-200 hover:bg-red-50"
              >
                <Trash2 size={18} aria-hidden="true" />
                Excluir lançamento
              </button>
            </div>
          )}
        </div>
      </form>

      {sheet === 'category' && (
        <CategorySheet
          categories={pickerCategories}
          value={categoryId}
          onChange={setCategoryId}
          onClose={() => setSheet(null)}
        />
      )}
      {sheet === 'account' && (
        <OptionSheet
          title={kind === 'transfer' ? 'Conta de origem' : 'Conta'}
          options={accountOptions}
          value={accountId}
          onChange={(v) => {
            setAccountId(v)
            if (v === toAccountId) setToAccountId('')
          }}
          onClose={() => setSheet(null)}
        />
      )}
      {sheet === 'to' && (
        <OptionSheet
          title="Conta de destino"
          options={accountOptions.filter((o) => o.value !== accountId)}
          value={toAccountId}
          onChange={setToAccountId}
          onClose={() => setSheet(null)}
        />
      )}
      {sheet === 'card' && (
        <OptionSheet
          title="Cartão de crédito"
          options={cardOptions}
          value={cardId}
          onChange={(v) => {
            setCardId(v)
            setInvoiceOverride(null)
          }}
          onClose={() => setSheet(null)}
        />
      )}
    </FormSheet>
  )
}

/* ------------------------------------------------------------------ */
/* Peças do formulário em linhas                                        */
/* ------------------------------------------------------------------ */

/** Tela cheia no celular; janela centralizada no computador. */
function FormSheet({
  title,
  subtitle,
  onClose,
  children,
}: {
  title: string
  subtitle?: string
  onClose: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDivElement>(null)
  // Voltar (gesto do celular) fecha o formulário em vez de sair do app
  useBackToClose(true, onClose)
  useEffect(() => {
    // Esc fecha só a janela de cima (ex.: a lista de categorias aberta sobre o formulário)
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && isTopDialog(ref.current) && onClose()
    document.addEventListener('keydown', onKey)
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = previous
    }
  }, [onClose])

  return createPortal(
    <div className="fixed inset-0 z-50 flex justify-center sm:items-center sm:p-4">
      <button aria-label="Fechar" className="absolute inset-0 hidden bg-black/50 sm:block" onClick={onClose} />
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={subtitle ? `${title}, ${subtitle}` : title}
        className="relative flex h-dvh w-full flex-col bg-white sm:h-auto sm:max-h-[92dvh] sm:max-w-lg sm:rounded-2xl sm:shadow-xl"
      >
        {children}
      </div>
    </div>,
    document.body,
  )
}

function Row({
  icon,
  children,
  align = 'center',
}: {
  icon: ReactNode
  children: ReactNode
  align?: 'center' | 'start'
}) {
  return (
    <div
      className={`flex min-h-16 gap-4 border-b border-slate-100 px-4 py-3 ${align === 'start' ? 'items-start' : 'items-center'}`}
    >
      <span className="flex w-6 shrink-0 justify-center text-slate-500">{icon}</span>
      {children}
    </div>
  )
}

/** Linha que abre uma janela de escolha (categoria, conta, cartão). */
function PickRow({
  label,
  color,
  icon,
  text,
  muted,
  disabled,
  hint,
  onClick,
}: {
  label: string
  color?: string
  icon: string
  text: string
  muted?: boolean
  disabled?: boolean
  hint?: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="flex min-h-16 w-full items-center gap-3 border-b border-slate-100 px-3 py-2.5 text-left hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-70"
    >
      <ColorDot color={color ?? '#94a3b8'} icon={icon} />
      <span className="min-w-0 flex-1">
        <span className="block text-xs text-slate-500">{label}</span>
        <span className={`block truncate text-base ${muted ? 'text-slate-400' : 'text-slate-900'}`}>{text}</span>
        {hint && <span className="block text-xs text-slate-500">{hint}</span>}
      </span>
      {!disabled && <ChevronDown size={18} aria-hidden="true" className="shrink-0 text-slate-400" />}
    </button>
  )
}

/** Data mostrada como "Hoje"/"Ontem"; o seletor nativo cobre a linha inteira. */
function DateRow({
  id,
  icon,
  label,
  value,
  onChange,
  hint,
}: {
  id: string
  icon: ReactNode
  label: string
  value: string
  onChange: (value: string) => void
  hint?: string
}) {
  return (
    <div className="relative flex min-h-16 items-center gap-4 border-b border-slate-100 px-4 py-3 focus-within:bg-slate-50">
      <span className="flex w-6 shrink-0 justify-center text-slate-500">{icon}</span>
      <span className="min-w-0 flex-1">
        <label htmlFor={id} className="block text-base text-slate-900">
          {label}
        </label>
        {hint && <span className="block text-xs text-slate-500">{hint}</span>}
      </span>
      <span className="shrink-0 font-medium">{friendlyDate(value)}</span>
      <input
        id={id}
        type="date"
        required
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onClick={(e) => {
          try {
            e.currentTarget.showPicker?.()
          } catch {
            // Navegadores sem showPicker abrem o seletor pelo toque no próprio campo
          }
        }}
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
      />
    </div>
  )
}
