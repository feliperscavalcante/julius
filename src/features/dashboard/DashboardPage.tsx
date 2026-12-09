import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { Alert, Card, ListSkeleton } from '../../components/ui'
import { dbErrorMessage } from '../../lib/dbErrors'
import {
  addDays,
  addMonths,
  firstDayOfMonth,
  formatMonth,
  formatShortDate,
  lastDayOfMonth,
  todayIso,
} from '../../lib/dates'
import { formatCents } from '../../lib/money'
import { useAccountBalances, useAccounts } from '../accounts/api'
import { useAuth } from '../auth/AuthContext'
import { useDataOwner } from '../sharing/DataOwnerContext'
import { invoiceKey, summarizeInvoice, useCardInvoices, useCards } from '../cards/api'
import { invoiceDueDate, invoiceStatus, relevantInvoiceMonth } from '../cards/invoice'
import { StatusBadge } from '../cards/StatusBadge'
import { useCategories } from '../categories/api'
import { useGoals } from '../goals/api'
import { goalProgress } from '../goals/progress'
import { useMonthTransactions, useTransactionsRange } from '../transactions/api'
import CategoryBars from './CategoryBars'
import GettingStarted from './GettingStarted'
import IncomeExpenseChart from './IncomeExpenseChart'
import { expensesByCategory, monthlyTotals, projectedBalance } from './metrics'

const HISTORY_MONTHS = 6
const UPCOMING_DAYS = 15

export default function DashboardPage() {
  const { profile } = useAuth()
  const { readOnly, ownerName } = useDataOwner()
  const greeting = readOnly ? `Finanças de ${ownerName}` : `Olá${profile ? `, ${profile.display_name}` : ''}!`
  const today = todayIso()
  const month = firstDayOfMonth(today)
  const historyFrom = addMonths(month, -(HISTORY_MONTHS - 1))

  const accounts = useAccounts()
  const balances = useAccountBalances()
  const categories = useCategories()
  const cards = useCards()
  const invoices = useCardInvoices()
  const monthTx = useMonthTransactions(month)
  const goals = useGoals()
  const history = useTransactionsRange(historyFrom, lastDayOfMonth(month))

  const activeAccounts = (accounts.data ?? []).filter((a) => !a.archived)
  const activeCards = (cards.data ?? []).filter((c) => !c.archived)
  const byKey = useMemo(
    () => new Map((invoices.data ?? []).map((i) => [invoiceKey(i.credit_card_id, i.invoice_month), i])),
    [invoices.data],
  )

  const balance = activeAccounts
    .filter((a) => a.include_in_total)
    .reduce((sum, a) => sum + (balances.data?.get(a.id) ?? 0), 0)

  // Faturas: a que merece atenção agora em cada cartão
  const cardInvoices = activeCards.map((card) => {
    const totalsOf = (m: string) => summarizeInvoice(byKey.get(invoiceKey(card.id, m)))
    const m = relevantInvoiceMonth(card, today, totalsOf)
    const summary = totalsOf(m)
    return { card, month: m, summary, due: invoiceDueDate(m, card), status: invoiceStatus(m, card, summary, today) }
  })
  const invoicesDueThisMonth = cardInvoices
    .filter((i) => i.due <= lastDayOfMonth(month))
    .reduce((s, i) => s + i.summary.remaining_cents, 0)

  const rows = monthTx.data ?? []
  const income = rows.filter((t) => t.kind === 'income').reduce((s, t) => s + t.amount_cents, 0)
  const expense = rows.filter((t) => t.kind === 'expense').reduce((s, t) => s + t.amount_cents, 0)
  const projected = projectedBalance(balance, rows, month, invoicesDueThisMonth)

  const slices = expensesByCategory(rows, categories.data ?? [], month)
  const totals = monthlyTotals(history.data ?? [], month, HISTORY_MONTHS)

  // Próximos vencimentos: contas pendentes e faturas nos próximos dias
  const limit = addDays(today, UPCOMING_DAYS)
  const upcoming = [
    ...rows
      .filter((t) => !t.paid && !t.credit_card_id && t.kind === 'expense' && t.date <= limit)
      .map((t) => ({ key: t.id, label: t.description, date: t.date, amount: t.amount_cents, href: '/lancamentos' })),
    ...cardInvoices
      .filter((i) => i.summary.remaining_cents > 0 && i.due <= limit)
      .map((i) => ({
        key: i.card.id,
        label: `Fatura ${i.card.name}`,
        date: i.due,
        amount: i.summary.remaining_cents,
        href: `/cartoes/${i.card.id}`,
      })),
  ].sort((a, b) => a.date.localeCompare(b.date))

  const loading = accounts.isLoading || balances.isLoading || monthTx.isLoading
  const loadError = [accounts, balances, categories, cards, invoices, monthTx, history].find((q) => q.error)?.error

  if (loadError) {
    return (
      <section className="flex flex-col gap-4">
        <h1 className="text-2xl font-bold">{greeting}</h1>
        <Alert tone="error">{dbErrorMessage(loadError)}</Alert>
      </section>
    )
  }

  if (!loading && activeAccounts.length === 0) {
    return (
      <section className="flex flex-col gap-4">
        <h1 className="text-2xl font-bold">{greeting}</h1>
        {!readOnly && <GettingStarted />}
      </section>
    )
  }

  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold">{greeting}</h1>

      {!readOnly && <GettingStarted />}

      {loading ? (
        <ListSkeleton rows={3} />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {/* Saldos */}
          <Card className="p-5">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-sm text-slate-600">Saldo nas contas</p>
                <p className={`text-2xl font-bold tabular-nums sm:text-3xl ${balance < 0 ? 'text-red-600' : ''}`}>
                  {formatCents(balance)}
                </p>
              </div>
              <div>
                <p className="text-sm text-slate-600">Previsto p/ fim do mês</p>
                <p
                  className={`text-2xl font-bold tabular-nums sm:text-3xl ${projected < 0 ? 'text-red-600' : 'text-slate-700'}`}
                >
                  {formatCents(projected)}
                </p>
              </div>
            </div>
            <p className="mt-2 text-xs text-slate-500">
              O previsto desconta contas pendentes e faturas que vencem até {formatShortDate(lastDayOfMonth(month))}.
            </p>
          </Card>

          {/* Mês */}
          <Card className="p-5">
            <div className="mb-3 flex items-baseline justify-between">
              <p className="text-sm text-slate-600">{formatMonth(month)}</p>
              <Link to="/lancamentos" className="text-sm font-semibold text-brand-700">
                Lançamentos →
              </Link>
            </div>
            <dl className="grid grid-cols-3 gap-3">
              <Stat label="Receitas" value={income} tone="text-emerald-600" />
              <Stat label="Despesas" value={expense} tone="text-red-600" />
              <Stat label="Resultado" value={income - expense} tone={income - expense < 0 ? 'text-red-600' : ''} />
            </dl>
          </Card>

          {/* Próximos vencimentos */}
          <Card className="p-5">
            <p className="mb-3 text-sm text-slate-600">Vencimentos nos próximos {UPCOMING_DAYS} dias</p>
            {upcoming.length === 0 ? (
              <p className="text-sm text-slate-500">Nada pendente. 🎉</p>
            ) : (
              <ul className="flex flex-col divide-y divide-slate-100">
                {upcoming.map((u) => (
                  <li key={u.key}>
                    <Link to={u.href} className="flex items-center gap-3 py-2">
                      <span
                        className={`w-12 shrink-0 text-xs font-semibold ${u.date < today ? 'text-red-600' : 'text-slate-500'}`}
                      >
                        {u.date < today ? 'atrasado' : formatShortDate(u.date).slice(0, 5)}
                      </span>
                      <span className="min-w-0 flex-1 truncate">{u.label}</span>
                      <span className="font-semibold tabular-nums">{formatCents(u.amount)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {/* Faturas */}
          {cardInvoices.length > 0 && (
            <Card className="p-5">
              <div className="mb-3 flex items-baseline justify-between">
                <p className="text-sm text-slate-600">Faturas</p>
                <Link to="/cartoes" className="text-sm font-semibold text-brand-700">
                  Cartões →
                </Link>
              </div>
              <ul className="flex flex-col gap-3">
                {cardInvoices.map(({ card, summary, due, status }) => (
                  <li key={card.id}>
                    <Link to={`/cartoes/${card.id}`} className="flex items-center gap-3">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">💳 {card.name}</span>
                        <span className="text-xs text-slate-500">vence {formatShortDate(due)}</span>
                      </span>
                      <span className="font-bold tabular-nums">{formatCents(summary.remaining_cents)}</span>
                      <StatusBadge status={status} />
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          {/* Objetivos */}
          {(goals.data ?? []).length > 0 && (
            <Card className="p-5">
              <div className="mb-3 flex items-baseline justify-between">
                <p className="text-sm text-slate-600">Objetivos</p>
                <Link to="/objetivos" className="text-sm font-semibold text-brand-700">
                  Ver todos →
                </Link>
              </div>
              <ul className="flex flex-col gap-3">
                {(goals.data ?? []).slice(0, 3).map((g) => {
                  const p = goalProgress(g, balances.data?.get(g.account_id ?? '') ?? 0, today)
                  return (
                    <li key={g.id}>
                      <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
                        <span className="min-w-0 truncate">
                          {g.icon || '🎯'} {g.name}
                        </span>
                        <span className="shrink-0 tabular-nums">
                          <strong>{formatCents(p.saved_cents)}</strong>
                          <span className="text-xs text-slate-500"> de {formatCents(g.target_cents)}</span>
                        </span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${p.percent}%`, backgroundColor: g.color }}
                        />
                      </div>
                    </li>
                  )
                })}
              </ul>
            </Card>
          )}

          {/* Despesas por categoria */}
          <Card className="p-5">
            <p className="mb-3 text-sm text-slate-600">Despesas por categoria · {formatMonth(month).toLowerCase()}</p>
            {slices.length === 0 ? (
              <p className="text-sm text-slate-500">Nenhuma despesa neste mês ainda.</p>
            ) : (
              <CategoryBars slices={slices} />
            )}
          </Card>

          {/* Histórico */}
          <Card className="p-5">
            <p className="mb-3 text-sm text-slate-600">Receitas e despesas · últimos {HISTORY_MONTHS} meses</p>
            {history.isLoading ? <ListSkeleton rows={2} /> : <IncomeExpenseChart data={totals} />}
          </Card>
        </div>
      )}
    </section>
  )
}

function Stat({ label, value, tone }: { label: string; value: number; tone: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className={`truncate text-sm font-bold tabular-nums sm:text-base ${tone}`}>{formatCents(value)}</dd>
    </div>
  )
}
