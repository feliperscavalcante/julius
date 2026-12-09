import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Alert, Button, Card, ListSkeleton, PageHeader } from '../../components/ui'
import { addMonths, firstDayOfMonth, formatDayHeading, formatMonth, todayIso } from '../../lib/dates'
import { dbErrorMessage } from '../../lib/dbErrors'
import { formatCents, isMoneyHidden } from '../../lib/money'
import type { Transaction } from '../../types/database'
import { summarizeInvoice, useCardInvoices, useCards } from '../cards/api'
import { invoiceDueDate } from '../cards/invoice'
import { categoryLabel, useCategories } from '../categories/api'
import { useDataOwner } from '../sharing/DataOwnerContext'
import { useMonthTransactions } from '../transactions/api'
import { useTogglePaid } from '../transactions/useTogglePaid'
import type { TxMode } from '../transactions/modes'
import { TypeChooser } from '../transactions/NewTransactionMenu'
import TransactionEditor from '../transactions/TransactionEditor'
import TransactionRow from '../transactions/TransactionRow'
import { useWhereLabel } from '../transactions/useWhereLabel'
import { calendarWeeks, dayMarks, type DayMarks } from './calendar'

const WEEKDAYS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S']
const WEEKDAY_NAMES = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado']

/** Valor curto para caber na célula: 1.234,56 -> "1,2 mil". */
function compact(cents: number): string {
  if (isMoneyHidden()) return '•••'
  const v = cents / 100
  if (v >= 1000) return `${(v / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mil`
  return v.toLocaleString('pt-BR', { maximumFractionDigits: 0 })
}

export default function CalendarPage() {
  const { readOnly } = useDataOwner()
  const today = todayIso()
  const [month, setMonth] = useState(() => firstDayOfMonth(today))
  const [selected, setSelected] = useState(today)
  const [editing, setEditing] = useState<Transaction | TxMode | null>(null)
  const [choosing, setChoosing] = useState(false)

  const transactions = useMonthTransactions(month)
  const cards = useCards()
  const invoices = useCardInvoices()
  const categories = useCategories()
  const togglePaid = useTogglePaid()
  const whereLabel = useWhereLabel()

  // Faturas que vencem neste mês, com o que falta pagar
  const dues = useMemo(() => {
    const cardById = new Map((cards.data ?? []).filter((c) => !c.archived).map((c) => [c.id, c]))
    return (invoices.data ?? []).flatMap((i) => {
      const card = cardById.get(i.credit_card_id)
      if (!card) return []
      const due = invoiceDueDate(i.invoice_month, card)
      if (firstDayOfMonth(due) !== month) return []
      const s = summarizeInvoice(i)
      return s.total_cents > 0 ? [{ card, due, remaining_cents: s.remaining_cents, total_cents: s.total_cents }] : []
    })
  }, [cards.data, invoices.data, month])

  const rows = useMemo(() => transactions.data ?? [], [transactions.data])
  const marks = useMemo(
    () =>
      dayMarks(
        rows,
        dues.filter((d) => d.remaining_cents > 0).map((d) => d.due),
      ),
    [rows, dues],
  )
  const weeks = calendarWeeks(month)
  const categoryById = new Map((categories.data ?? []).map((c) => [c.id, c]))

  const dayRows = rows.filter((t) => t.date === selected)
  const dayDues = dues.filter((d) => d.due === selected)
  const monthIncome = rows.filter((t) => t.kind === 'income').reduce((s, t) => s + t.amount_cents, 0)
  const monthExpense = rows.filter((t) => t.kind === 'expense').reduce((s, t) => s + t.amount_cents, 0)

  function goTo(m: string) {
    setMonth(m)
    setSelected(m === firstDayOfMonth(today) ? today : m)
  }

  return (
    <section className="flex flex-col gap-4">
      <PageHeader title="Calendário" />

      <div className="flex items-center justify-between rounded-2xl bg-white p-2 shadow-sm ring-1 ring-slate-200">
        <Button variant="ghost" aria-label="Mês anterior" onClick={() => goTo(addMonths(month, -1))}>
          ‹
        </Button>
        <button className="font-semibold" onClick={() => goTo(firstDayOfMonth(today))} title="Voltar para o mês atual">
          {formatMonth(month)}
        </button>
        <Button variant="ghost" aria-label="Próximo mês" onClick={() => goTo(addMonths(month, 1))}>
          ›
        </Button>
      </div>

      {transactions.error ? (
        <Alert tone="error">{dbErrorMessage(transactions.error)}</Alert>
      ) : transactions.isLoading ? (
        <ListSkeleton rows={4} />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:items-start">
          <Card className="p-3 sm:p-4">
            <table className="w-full table-fixed border-separate border-spacing-1">
              <caption className="sr-only">
                {formatMonth(month)}: toque em um dia para ver os lançamentos. Receitas em verde, despesas em vermelho.
              </caption>
              <thead>
                <tr>
                  {WEEKDAYS.map((d, i) => (
                    <th key={i} scope="col" className="pb-1 text-xs font-medium text-slate-500">
                      <abbr title={WEEKDAY_NAMES[i]} className="no-underline">
                        {d}
                      </abbr>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {weeks.map((week, wi) => (
                  <tr key={wi}>
                    {week.map((day, di) => {
                      if (!day) return <td key={di} />
                      const m = marks.get(day)
                      const isSelected = day === selected
                      const isToday = day === today
                      return (
                        <td key={di} className="p-0 align-top">
                          <button
                            onClick={() => setSelected(day)}
                            aria-pressed={isSelected}
                            aria-label={dayLabel(day, m)}
                            className={`flex h-16 w-full flex-col items-center gap-0.5 rounded-xl pt-1 text-sm transition sm:h-20 ${
                              isSelected
                                ? 'bg-brand-700 text-white'
                                : isToday
                                  ? 'ring-2 ring-brand-600 hover:bg-slate-50'
                                  : 'hover:bg-slate-50'
                            }`}
                          >
                            <span className="flex items-center gap-1 font-semibold">
                              {Number(day.slice(8))}
                              {(m?.pending || m?.invoice) && (
                                <span
                                  className={`h-1.5 w-1.5 rounded-full ${isSelected ? 'bg-white' : 'bg-amber-500'}`}
                                  aria-hidden="true"
                                />
                              )}
                            </span>
                            {m && m.income_cents > 0 && (
                              <span
                                className={`max-w-full truncate px-0.5 text-[10px] leading-tight tabular-nums ${isSelected ? 'text-white' : 'text-emerald-600'}`}
                              >
                                +{compact(m.income_cents)}
                              </span>
                            )}
                            {m && m.expense_cents > 0 && (
                              <span
                                className={`max-w-full truncate px-0.5 text-[10px] leading-tight tabular-nums ${isSelected ? 'text-white' : 'text-red-600'}`}
                              >
                                −{compact(m.expense_cents)}
                              </span>
                            )}
                          </button>
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 px-1 text-xs text-slate-500">
              <span>
                Receitas <strong className="text-emerald-600 tabular-nums">{formatCents(monthIncome)}</strong>
              </span>
              <span>
                Despesas <strong className="text-red-600 tabular-nums">{formatCents(monthExpense)}</strong>
              </span>
              <span className="flex items-center gap-1">
                <span className="h-1.5 w-1.5 rounded-full bg-amber-500" aria-hidden="true" /> pendente ou fatura
              </span>
            </div>
          </Card>

          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-3 px-1">
              <h2 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
                {firstDayOfMonth(selected) === month ? formatDayHeading(selected) : 'Escolha um dia'}
              </h2>
              {!readOnly && firstDayOfMonth(selected) === month && (
                <button className="text-sm font-semibold text-brand-700" onClick={() => setChoosing(true)}>
                  + Lançar neste dia
                </button>
              )}
            </div>
            {dayRows.length === 0 && dayDues.length === 0 ? (
              <Card className="p-4 text-sm text-slate-500">Nada neste dia.</Card>
            ) : (
              <Card>
                <ul className="divide-y divide-slate-100">
                  {dayDues.map((d) => (
                    <li key={d.card.id}>
                      <Link to={`/cartoes/${d.card.id}`} className="flex items-center gap-3 px-4 py-3">
                        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-amber-50 text-lg">
                          💳
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium">Vence a fatura {d.card.name}</span>
                          <span className="block text-xs text-slate-500">
                            {d.remaining_cents > 0 ? 'Falta pagar' : 'Paga'} · total {formatCents(d.total_cents)}
                          </span>
                        </span>
                        <span className="font-semibold tabular-nums">{formatCents(d.remaining_cents)}</span>
                      </Link>
                    </li>
                  ))}
                  {dayRows.map((t) => (
                    <TransactionRow
                      key={t.id}
                      transaction={t}
                      category={t.category_id ? categoryById.get(t.category_id) : undefined}
                      categoryName={
                        t.category_id && categoryById.get(t.category_id)
                          ? categoryLabel(categoryById.get(t.category_id)!, categories.data ?? [])
                          : undefined
                      }
                      where={whereLabel(t)}
                      onClick={() => !readOnly && setEditing(t)}
                      onTogglePaid={readOnly || t.credit_card_id ? undefined : () => togglePaid.toggle(t)}
                    />
                  ))}
                </ul>
              </Card>
            )}
          </div>
        </div>
      )}

      {editing && (
        <TransactionEditor
          transaction={typeof editing === 'string' ? null : editing}
          defaultMode={typeof editing === 'string' ? editing : undefined}
          defaultDate={selected}
          onClose={() => setEditing(null)}
        />
      )}
      {choosing && (
        <TypeChooser
          title={`Lançar em ${formatDayHeading(selected).toLowerCase()}`}
          hasCards={(cards.data ?? []).some((c) => !c.archived)}
          onPick={setEditing}
          onClose={() => setChoosing(false)}
        />
      )}
      {togglePaid.dialog}
    </section>
  )
}

function dayLabel(day: string, m: DayMarks | undefined) {
  const parts = [formatDayHeading(day)]
  if (m?.income_cents) parts.push(`receitas ${formatCents(m.income_cents)}`)
  if (m?.expense_cents) parts.push(`despesas ${formatCents(m.expense_cents)}`)
  if (m?.pending) parts.push('com pendências')
  if (m?.invoice) parts.push('vencimento de fatura')
  return parts.join(', ')
}
