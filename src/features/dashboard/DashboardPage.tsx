import { AlertTriangle, SlidersHorizontal } from 'lucide-react'
import { Fragment, useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Alert, Button, Card, ColorDot, ListSkeleton } from '../../components/ui'
import {
  addDays,
  addMonths,
  firstDayOfMonth,
  formatMonth,
  formatShortDate,
  lastDayOfMonth,
  todayIso,
} from '../../lib/dates'
import { dbErrorMessage } from '../../lib/dbErrors'
import { formatCents } from '../../lib/money'
import { useAccountBalances, useAccounts } from '../accounts/api'
import { useAuth } from '../auth/AuthContext'
import { useBudgets } from '../budgets/api'
import { ProgressBar } from '../budgets/BudgetsPage'
import { budgetProgress } from '../budgets/progress'
import { invoiceKey, summarizeInvoice, usedLimit, useCardInvoices, useCards } from '../cards/api'
import { invoiceDueDate, invoiceStatus, relevantInvoiceMonth } from '../cards/invoice'
import { StatusBadge } from '../cards/StatusBadge'
import { useCategories } from '../categories/api'
import { useGoals } from '../goals/api'
import { goalProgress } from '../goals/progress'
import { useTransactionsSince, useUnpaidTransactions } from '../reports/api'
import { useSettings } from '../settings/SettingsContext'
import { useDataOwner } from '../sharing/DataOwnerContext'
import { useMonthTransactions, useTransactionsRange } from '../transactions/api'
import BalanceSparkline from './BalanceSparkline'
import { accountBalanceAt, monthBalances, type InvoiceDue } from './balances'
import CategoryBars from './CategoryBars'
import CustomizeDashboard from './CustomizeDashboard'
import GettingStarted from './GettingStarted'
import IncomeExpenseChart from './IncomeExpenseChart'
import { resolveLayout, type DashboardBlockId } from './layout'
import { cardLimitTotals, expensesByCategory, expensesByRecurrence, futureInstallments, monthlyTotals } from './metrics'

const HISTORY_MONTHS = 6
const UPCOMING_DAYS = 15

export default function DashboardPage() {
  const { profile } = useAuth()
  const { readOnly, ownerName } = useDataOwner()
  const greeting = readOnly ? `Finanças de ${ownerName}` : `Olá${profile ? `, ${profile.display_name}` : ''}!`
  const today = todayIso()
  const [month, setMonth] = useState(() => firstDayOfMonth(today))
  const monthEnd = lastDayOfMonth(month)
  const isCurrentMonth = month === firstDayOfMonth(today)
  const { dashboard: dashboardLayout } = useSettings()
  const [customizing, setCustomizing] = useState(false)

  const accounts = useAccounts()
  const balances = useAccountBalances()
  const categories = useCategories()
  const cards = useCards()
  const invoices = useCardInvoices()
  const goals = useGoals()
  const monthTx = useMonthTransactions(month)
  const budgets = useBudgets(month)
  const since = useTransactionsSince(month)
  const unpaid = useUnpaidTransactions()
  const history = useTransactionsRange(addMonths(month, -(HISTORY_MONTHS - 1)), monthEnd)

  const activeAccounts = useMemo(() => (accounts.data ?? []).filter((a) => !a.archived), [accounts.data])
  const activeCards = useMemo(() => (cards.data ?? []).filter((c) => !c.archived), [cards.data])
  const includedIds = useMemo(
    () => new Set(activeAccounts.filter((a) => a.include_in_total).map((a) => a.id)),
    [activeAccounts],
  )
  const currentBalance = [...includedIds].reduce((sum, id) => sum + (balances.data?.get(id) ?? 0), 0)

  // Faturas com saldo a pagar, com a data de vencimento de cada uma
  const invoicesDue: InvoiceDue[] = useMemo(() => {
    const cardById = new Map(activeCards.map((c) => [c.id, c]))
    return (invoices.data ?? []).flatMap((i) => {
      const card = cardById.get(i.credit_card_id)
      const remaining = summarizeInvoice(i).remaining_cents
      return card && remaining > 0
        ? [{ due_date: invoiceDueDate(i.invoice_month, card), remaining_cents: remaining }]
        : []
    })
  }, [invoices.data, activeCards])

  const saldo = useMemo(
    () =>
      monthBalances({
        current_cents: currentBalance,
        includedIds,
        fromMonthStart: since.data ?? [],
        unpaid: unpaid.data ?? [],
        invoices: invoicesDue,
        month,
        today,
      }),
    [currentBalance, includedIds, since.data, unpaid.data, invoicesDue, month, today],
  )

  // Faturas que merecem atenção agora em cada cartão
  const byKey = new Map((invoices.data ?? []).map((i) => [invoiceKey(i.credit_card_id, i.invoice_month), i]))
  const cardInvoices = activeCards.map((card) => {
    const totalsOf = (m: string) => summarizeInvoice(byKey.get(invoiceKey(card.id, m)))
    const m = relevantInvoiceMonth(card, today, totalsOf)
    const summary = totalsOf(m)
    return { card, summary, due: invoiceDueDate(m, card), status: invoiceStatus(m, card, summary, today) }
  })

  const rows = monthTx.data ?? []
  const income = rows.filter((t) => t.kind === 'income').reduce((s, t) => s + t.amount_cents, 0)
  const expense = rows.filter((t) => t.kind === 'expense').reduce((s, t) => s + t.amount_cents, 0)
  const savingsRate = income > 0 ? Math.round(((income - expense) / income) * 100) : null

  // Despesas pendentes em conta até o fim do mês (inclui atrasadas)
  const pendingExpenses = (unpaid.data ?? []).filter(
    (t) => t.kind === 'expense' && !t.credit_card_id && t.date <= monthEnd,
  )
  const pendingTotal = pendingExpenses.reduce((s, t) => s + t.amount_cents, 0)

  // Saldo de cada conta no fim do mês exibido (final no passado, previsto no futuro)
  const accountAtMonthEnd = (accountId: string) =>
    accountBalanceAt(
      accountId,
      balances.data?.get(accountId) ?? 0,
      since.data ?? [],
      unpaid.data ?? [],
      monthEnd,
      today,
    )

  const recentExpenses = rows
    .filter((t) => t.kind === 'expense')
    .sort((a, b) => b.date.localeCompare(a.date) || b.created_at.localeCompare(a.created_at))
    .slice(0, 5)
  const categoryById = new Map((categories.data ?? []).map((c) => [c.id, c]))
  const cardName = new Map(activeCards.map((c) => [c.id, c.name]))
  const accountName = new Map((accounts.data ?? []).map((a) => [a.id, a.name]))

  const budget = budgetProgress(budgets.data ?? [], rows, categories.data ?? [], month)
  const slices = expensesByCategory(rows, categories.data ?? [], month)
  const totals = monthlyTotals(history.data ?? [], month, HISTORY_MONTHS)
  const split = expensesByRecurrence(rows, month)
  const future = futureInstallments(since.data ?? [], month)
  const limits = cardLimitTotals(
    activeCards.map((c) => ({ limit_cents: c.limit_cents, used_cents: usedLimit(c.id, invoices.data ?? []) })),
  )

  // Próximos vencimentos (só no mês atual)
  const limit = addDays(today, UPCOMING_DAYS)
  const upcoming = [
    ...pendingExpenses
      .filter((t) => t.date <= limit)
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
  const loadError = [accounts, balances, categories, cards, invoices, monthTx, history, since, unpaid].find(
    (q) => q.error,
  )?.error

  const header = (
    <div className="flex items-center justify-between gap-3">
      <h1 className="min-w-0 truncate text-2xl font-bold">{greeting}</h1>
      <Button variant="ghost" onClick={() => setCustomizing(true)} aria-label="Personalizar resumo">
        <SlidersHorizontal size={18} aria-hidden="true" />
        <span className="ml-2 hidden sm:inline">Personalizar</span>
      </Button>
    </div>
  )

  if (loadError) {
    return (
      <section className="flex flex-col gap-4">
        {header}
        <Alert tone="error">{dbErrorMessage(loadError)}</Alert>
      </section>
    )
  }

  if (!loading && activeAccounts.length === 0) {
    return (
      <section className="flex flex-col gap-4">
        {header}
        {!readOnly && <GettingStarted />}
      </section>
    )
  }

  const tone = (v: number | null) => (v !== null && v < 0 ? 'text-red-600' : '')
  const middleValue = saldo.now_cents ?? saldo.projected_cents ?? 0
  const rightValue = saldo.tense === 'past' ? (saldo.now_cents ?? 0) - saldo.start_cents : (saldo.projected_cents ?? 0)

  const saldoBlock = (
    <>
      <Card className="p-5 lg:col-span-2">
        <dl className="flex flex-col gap-3">
          <div className="text-center">
            <dt className="text-xs text-slate-500">
              {saldo.tense === 'past'
                ? 'Saldo final'
                : saldo.tense === 'current'
                  ? 'Saldo hoje'
                  : 'Saldo no fim (previsto)'}
            </dt>
            <dd className={`text-2xl font-bold tabular-nums sm:text-3xl ${tone(middleValue)}`}>
              {formatCents(middleValue)}
            </dd>
          </div>
          <div className="flex justify-between gap-3">
            <div className="min-w-0">
              <dt className="text-xs text-slate-500">{saldo.tense === 'future' ? 'Início (previsto)' : 'Inicial'}</dt>
              <dd className={`truncate text-sm font-semibold tabular-nums ${tone(saldo.start_cents)}`}>
                {formatCents(saldo.start_cents)}
              </dd>
            </div>
            {saldo.tense !== 'future' && (
              <div className="min-w-0 text-right">
                <dt className="text-xs text-slate-500">
                  {saldo.tense === 'past' ? 'Variação no mês' : 'Previsto no fim do mês'}
                </dt>
                <dd className={`truncate text-sm font-semibold tabular-nums ${tone(rightValue)}`}>
                  {formatCents(rightValue)}
                </dd>
              </div>
            )}
          </div>
        </dl>
        <BalanceSparkline daily={saldo.daily} />
        {saldo.tense !== 'past' && (
          <p className="mt-1 text-xs text-slate-500">
            Previsto: saldo + receitas e despesas pendentes − faturas que vencem até {formatShortDate(monthEnd)}.
          </p>
        )}
      </Card>
    </>
  )
  const pendenciasBlock = (
    <>
      {pendingExpenses.length > 0 && saldo.tense !== 'future' && (
        <Card className="flex items-center gap-3 p-4 lg:col-span-2">
          <AlertTriangle aria-hidden="true" size={22} className="shrink-0 text-amber-600" />
          <p className="min-w-0 flex-1 text-sm">
            Você tem <strong>{pendingExpenses.length}</strong>{' '}
            {pendingExpenses.length === 1 ? 'despesa pendente' : 'despesas pendentes'} no total de{' '}
            <strong className="tabular-nums">{formatCents(pendingTotal)}</strong>.
          </p>
          <Link to="/lancamentos" className="shrink-0 text-sm font-semibold text-brand-700">
            Ver
          </Link>
        </Card>
      )}
    </>
  )
  const mesBlock = (
    <>
      <Card className="p-5">
        <div className="mb-3 flex items-baseline justify-between">
          <p className="text-sm text-slate-600">Receitas e despesas</p>
          <Link to="/lancamentos" className="text-sm font-semibold text-brand-700">
            Lançamentos →
          </Link>
        </div>
        <dl className="grid grid-cols-3 gap-3">
          <Stat label="Receitas" value={income} tone="text-emerald-600" />
          <Stat label="Despesas" value={expense} tone="text-red-600" />
          <Stat label="Resultado" value={income - expense} tone={income - expense < 0 ? 'text-red-600' : ''} />
        </dl>
        {savingsRate !== null && (
          <p className="mt-3 text-sm text-slate-600">
            {savingsRate >= 0 ? (
              <>
                Você guardou <strong className="text-emerald-600">{savingsRate}%</strong> do que recebeu.
              </>
            ) : (
              <>
                Gastou <strong className="text-red-600">{-savingsRate}%</strong> a mais do que recebeu.
              </>
            )}
          </p>
        )}
      </Card>
    </>
  )
  const contasBlock = (
    <>
      <Card className="p-5">
        <div className="mb-3 flex items-baseline justify-between">
          <p className="text-sm text-slate-600">
            Contas
            {saldo.tense === 'past' && <span className="text-xs text-slate-500"> · saldo final</span>}
            {saldo.tense === 'future' && <span className="text-xs text-slate-500"> · previsto no fim do mês</span>}
          </p>
          <Link to="/contas" className="text-sm font-semibold text-brand-700">
            Ver contas →
          </Link>
        </div>
        <ul className="flex flex-col gap-2">
          {activeAccounts.map((a) => {
            const now = balances.data?.get(a.id) ?? 0
            const end = accountAtMonthEnd(a.id)
            const main = saldo.tense === 'current' ? now : end
            return (
              <li key={a.id} className="flex items-center gap-3">
                <ColorDot color={a.color} icon="🏦" />
                <span className="min-w-0 flex-1 truncate text-sm font-medium">{a.name}</span>
                <span className="text-right tabular-nums">
                  <span className={`block text-sm font-semibold ${tone(main)}`}>{formatCents(main)}</span>
                  {saldo.tense === 'current' && (
                    <span className="block text-[11px] text-slate-500">previsto {formatCents(end)}</span>
                  )}
                </span>
              </li>
            )
          })}
        </ul>
      </Card>
    </>
  )
  const vencimentosBlock = (
    <>
      {isCurrentMonth && (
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
                      className={`w-14 shrink-0 text-xs font-semibold ${u.date < today ? 'text-red-600' : 'text-slate-500'}`}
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
      )}
    </>
  )
  const faturasBlock = (
    <>
      {isCurrentMonth && cardInvoices.length > 0 && (
        <Card className="p-5">
          <div className="mb-3 flex items-baseline justify-between">
            <p className="text-sm text-slate-600">Faturas</p>
            <Link to="/cartoes" className="text-sm font-semibold text-brand-700">
              Cartões →
            </Link>
          </div>
          {limits.limit_cents > 0 && (
            <div className="mb-4">
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="text-slate-600">Limite disponível</span>
                <span className="tabular-nums">
                  <strong>{formatCents(limits.available_cents)}</strong>
                  <span className="text-xs text-slate-500"> de {formatCents(limits.limit_cents)}</span>
                </span>
              </div>
              <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
                <div
                  className={`h-full rounded-full ${limits.used_cents > limits.limit_cents * 0.9 ? 'bg-red-500' : 'bg-brand-600'}`}
                  style={{ width: `${Math.min(100, (limits.used_cents / limits.limit_cents) * 100)}%` }}
                />
              </div>
              <p className="mt-1 text-xs text-slate-500">Usado {formatCents(limits.used_cents)} em todos os cartões</p>
            </div>
          )}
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
    </>
  )
  const orcamentosBlock = (
    <>
      <Card className="p-5">
        <div className="mb-3 flex items-baseline justify-between">
          <p className="text-sm text-slate-600">Orçamentos</p>
          <Link to="/orcamentos" className="text-sm font-semibold text-brand-700">
            {budget.rows.length ? 'Ver todos →' : 'Criar →'}
          </Link>
        </div>
        {budget.rows.length === 0 ? (
          <p className="text-sm text-slate-500">Nenhum orçamento definido para {formatMonth(month).toLowerCase()}.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {budget.rows.slice(0, 4).map((r) => (
              <li key={r.budget.id}>
                <div className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="min-w-0 truncate">
                    {r.category?.icon} {r.category?.name}
                  </span>
                  <span className="shrink-0 tabular-nums">
                    <strong>{formatCents(r.spent_cents)}</strong>
                    <span className="text-xs text-slate-500"> de {formatCents(r.budget.amount_cents)}</span>
                  </span>
                </div>
                <ProgressBar percent={r.percent} level={r.level} />
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  )
  const ultimasBlock = (
    <>
      <Card className="p-5">
        <div className="mb-3 flex items-baseline justify-between">
          <p className="text-sm text-slate-600">Últimas despesas</p>
          <Link to="/lancamentos" className="text-sm font-semibold text-brand-700">
            Ver todas →
          </Link>
        </div>
        {recentExpenses.length === 0 ? (
          <p className="text-sm text-slate-500">Nenhuma despesa neste mês.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {recentExpenses.map((t) => {
              const c = t.category_id ? categoryById.get(t.category_id) : undefined
              return (
                <li key={t.id} className="flex items-center gap-3">
                  <ColorDot color={c?.color ?? '#64748b'} icon={c?.icon} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{t.description}</span>
                    <span className="block truncate text-xs text-slate-500">
                      {formatShortDate(t.date).slice(0, 5)} ·{' '}
                      {t.credit_card_id
                        ? `💳 ${cardName.get(t.credit_card_id) ?? ''}`
                        : accountName.get(t.account_id ?? '')}
                    </span>
                  </span>
                  <span className={`text-sm font-semibold tabular-nums ${t.paid ? '' : 'opacity-60'}`}>
                    {formatCents(t.amount_cents)}
                  </span>
                </li>
              )
            })}
          </ul>
        )}
      </Card>
    </>
  )
  const objetivosBlock = (
    <>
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
                    <div className="h-full rounded-full" style={{ width: `${p.percent}%`, backgroundColor: g.color }} />
                  </div>
                </li>
              )
            })}
          </ul>
        </Card>
      )}
    </>
  )
  const categoriasBlock = (
    <>
      <Card className="p-5">
        <p className="mb-3 text-sm text-slate-600">Despesas por categoria</p>
        {slices.length === 0 ? (
          <p className="text-sm text-slate-500">Nenhuma despesa neste mês.</p>
        ) : (
          <CategoryBars slices={slices} />
        )}
      </Card>
    </>
  )
  const historicoBlock = (
    <>
      <Card className="p-5 lg:col-span-2">
        <p className="mb-3 text-sm text-slate-600">
          Receitas e despesas · {HISTORY_MONTHS} meses até {formatMonth(month).toLowerCase()}
        </p>
        {history.isLoading ? <ListSkeleton rows={2} /> : <IncomeExpenseChart data={totals} />}
      </Card>
    </>
  )

  const splitTotal = split.fixed_cents + split.installment_cents + split.single_cents
  const splitRows = [
    { key: 'fixas', label: 'Fixas', value: split.fixed_cents, color: 'bg-brand-600' },
    { key: 'parceladas', label: 'Parceladas', value: split.installment_cents, color: 'bg-sky-500' },
    { key: 'avulsas', label: 'Avulsas', value: split.single_cents, color: 'bg-slate-400' },
  ]
  const tiposBlock = (
    <Card className="p-5">
      <p className="mb-3 text-sm text-slate-600">Fixas, parceladas e avulsas</p>
      {splitTotal === 0 ? (
        <p className="text-sm text-slate-500">Nenhuma despesa neste mês.</p>
      ) : (
        <>
          <div className="flex h-3 gap-0.5 overflow-hidden rounded-full" aria-hidden="true">
            {splitRows
              .filter((r) => r.value > 0)
              .map((r) => (
                <div key={r.key} className={r.color} style={{ width: `${(r.value / splitTotal) * 100}%` }} />
              ))}
          </div>
          <dl className="mt-3 flex flex-col gap-1.5">
            {splitRows.map((r) => (
              <div key={r.key} className="flex items-center gap-2 text-sm">
                <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${r.color}`} aria-hidden="true" />
                <dt className="flex-1">{r.label}</dt>
                <dd className="tabular-nums">
                  <strong>{formatCents(r.value)}</strong>
                  <span className="ml-1 inline-block w-9 text-right text-xs text-slate-500">
                    {Math.round((r.value / splitTotal) * 100)}%
                  </span>
                </dd>
              </div>
            ))}
          </dl>
        </>
      )}
      {future.total_cents > 0 && future.last_month && (
        <p className="mt-3 border-t border-slate-100 pt-3 text-sm text-slate-600">
          Parcelas a vencer depois deste mês:{' '}
          <strong className="tabular-nums text-slate-900">{formatCents(future.total_cents)}</strong> em{' '}
          {future.purchases} {future.purchases === 1 ? 'compra' : 'compras'}, até{' '}
          {formatMonth(future.last_month).toLowerCase()}.
        </p>
      )}
    </Card>
  )

  const blockNodes: Record<DashboardBlockId, ReactNode> = {
    pendencias: pendenciasBlock,
    mes: mesBlock,
    contas: contasBlock,
    vencimentos: vencimentosBlock,
    faturas: faturasBlock,
    tipos: tiposBlock,
    orcamentos: orcamentosBlock,
    ultimas: ultimasBlock,
    objetivos: objetivosBlock,
    categorias: categoriasBlock,
    historico: historicoBlock,
  }
  const ordered = resolveLayout(dashboardLayout).filter((b) => b.visible)

  return (
    <section className="flex flex-col gap-4">
      {header}
      {!readOnly && <GettingStarted />}

      {/* Mês exibido */}
      <div className="flex items-center justify-between rounded-2xl bg-white p-2 shadow-sm ring-1 ring-slate-200">
        <Button variant="ghost" aria-label="Mês anterior" onClick={() => setMonth((m) => addMonths(m, -1))}>
          ‹
        </Button>
        <button
          className="font-semibold"
          onClick={() => setMonth(firstDayOfMonth(today))}
          title="Voltar para o mês atual"
        >
          {formatMonth(month)}
        </button>
        <Button variant="ghost" aria-label="Próximo mês" onClick={() => setMonth((m) => addMonths(m, 1))}>
          ›
        </Button>
      </div>

      {loading ? (
        <ListSkeleton rows={3} />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {saldoBlock}
          {ordered.map((b) => (
            <Fragment key={b.id}>{blockNodes[b.id]}</Fragment>
          ))}
        </div>
      )}
      {customizing && <CustomizeDashboard onClose={() => setCustomizing(false)} />}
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
