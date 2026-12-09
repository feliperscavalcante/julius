import { addMonths, firstDayOfMonth, lastDayOfMonth } from '../../lib/dates'
import type { Account, CardInvoiceTotals, Category, CategoryKind, CreditCard, Transaction } from '../../types/database'
import { invoiceClosingDate, invoiceDueDate, invoiceStatus, type InvoiceStatus } from '../cards/invoice'

/* ------------------------------------------------------------------ */
/* Períodos                                                             */
/* ------------------------------------------------------------------ */

export type PeriodPreset = 'this_month' | 'last_month' | 'last_3' | 'this_year' | 'last_12' | 'custom'

export const PERIOD_LABELS: Record<PeriodPreset, string> = {
  this_month: 'Este mês',
  last_month: 'Mês passado',
  last_3: 'Últimos 3 meses',
  this_year: 'Este ano',
  last_12: 'Últimos 12 meses',
  custom: 'Personalizado',
}

export interface Period {
  from: string
  to: string
}

export function periodFor(preset: Exclude<PeriodPreset, 'custom'>, today: string): Period {
  const month = firstDayOfMonth(today)
  switch (preset) {
    case 'this_month':
      return { from: month, to: lastDayOfMonth(month) }
    case 'last_month': {
      const m = addMonths(month, -1)
      return { from: m, to: lastDayOfMonth(m) }
    }
    case 'last_3':
      return { from: addMonths(month, -2), to: lastDayOfMonth(month) }
    case 'this_year':
      return { from: `${today.slice(0, 4)}-01-01`, to: `${today.slice(0, 4)}-12-31` }
    case 'last_12':
      return { from: addMonths(month, -11), to: lastDayOfMonth(month) }
  }
}

/** Primeiros dias de cada mês tocado pelo período. */
export function monthsInRange({ from, to }: Period): string[] {
  const months: string[] = []
  for (let m = firstDayOfMonth(from); m <= to; m = addMonths(m, 1)) months.push(m)
  return months
}

const inPeriod = (date: string, p: Period) => date >= p.from && date <= p.to

/* ------------------------------------------------------------------ */
/* Despesas (ou receitas) por categoria                                 */
/* ------------------------------------------------------------------ */

export interface CategoryRow {
  id: string | null
  name: string
  icon: string | null
  amount_cents: number
  count: number
  percent: number
  /** Subcategorias (e o próprio valor lançado direto na principal, como "geral") */
  children: Omit<CategoryRow, 'children'>[]
}

export function categoryReport(
  transactions: Transaction[],
  categories: Category[],
  kind: CategoryKind,
  period: Period,
): { rows: CategoryRow[]; total_cents: number } {
  const byId = new Map(categories.map((c) => [c.id, c]))
  const groups = new Map<
    string | null,
    { amount: number; count: number; children: Map<string, { amount: number; count: number }> }
  >()

  for (const t of transactions) {
    if (t.kind !== kind || !inPeriod(t.date, period)) continue
    const c = t.category_id ? byId.get(t.category_id) : undefined
    const rootId = c ? (c.parent_id ?? c.id) : null
    const g = groups.get(rootId) ?? { amount: 0, count: 0, children: new Map() }
    g.amount += t.amount_cents
    g.count++
    if (c) {
      const child = g.children.get(c.id) ?? { amount: 0, count: 0 }
      child.amount += t.amount_cents
      child.count++
      g.children.set(c.id, child)
    }
    groups.set(rootId, g)
  }

  const total = [...groups.values()].reduce((s, g) => s + g.amount, 0)
  const pct = (v: number) => (total ? (v / total) * 100 : 0)

  const rows: CategoryRow[] = [...groups.entries()]
    .map(([id, g]) => {
      const c = id ? byId.get(id) : undefined
      const hasSubcategories = [...g.children.keys()].some((childId) => childId !== id)
      return {
        id,
        name: c?.name ?? 'Sem categoria',
        icon: c?.icon ?? null,
        amount_cents: g.amount,
        count: g.count,
        percent: pct(g.amount),
        children: hasSubcategories
          ? [...g.children.entries()]
              .map(([childId, v]) => ({
                id: childId,
                name: childId === id ? `${c?.name} (geral)` : (byId.get(childId)?.name ?? '?'),
                icon: byId.get(childId)?.icon ?? null,
                amount_cents: v.amount,
                count: v.count,
                percent: pct(v.amount),
              }))
              .sort((a, b) => b.amount_cents - a.amount_cents)
          : [],
      }
    })
    .sort((a, b) => b.amount_cents - a.amount_cents)

  return { rows, total_cents: total }
}

/* ------------------------------------------------------------------ */
/* Receitas x despesas mês a mês                                        */
/* ------------------------------------------------------------------ */

export interface MonthlyRow {
  month: string
  income_cents: number
  expense_cents: number
  result_cents: number
  /** Soma dos resultados desde o primeiro mês do período */
  accumulated_cents: number
}

export function monthlyReport(transactions: Transaction[], period: Period): MonthlyRow[] {
  const rows = new Map(
    monthsInRange(period).map((m) => [
      m,
      { month: m, income_cents: 0, expense_cents: 0, result_cents: 0, accumulated_cents: 0 },
    ]),
  )
  for (const t of transactions) {
    if (!inPeriod(t.date, period)) continue
    const row = rows.get(firstDayOfMonth(t.date))
    if (!row) continue
    if (t.kind === 'income') row.income_cents += t.amount_cents
    else if (t.kind === 'expense') row.expense_cents += t.amount_cents
  }
  let acc = 0
  return [...rows.values()].map((r) => {
    const result = r.income_cents - r.expense_cents
    acc += result
    return { ...r, result_cents: result, accumulated_cents: acc }
  })
}

/* ------------------------------------------------------------------ */
/* Extrato de conta (com saldo linha a linha)                           */
/* ------------------------------------------------------------------ */

/** Efeito de um lançamento no saldo de uma conta (positivo entra, negativo sai). */
/** Dia em que o lançamento mexeu no saldo: data do pagamento, ou a do lançamento se ainda não há. */
export function paidDate(t: Transaction): string {
  return t.paid ? (t.paid_on ?? t.date) : t.date
}

export function accountEffect(t: Transaction, accountId: string): number {
  if (t.kind === 'transfer') {
    if (t.transfer_account_id === accountId) return t.amount_cents
    if (t.account_id === accountId) return -t.amount_cents
    return 0
  }
  if (t.account_id !== accountId) return 0
  return t.kind === 'income' ? t.amount_cents : -t.amount_cents
}

export interface StatementRow {
  transaction: Transaction
  effect_cents: number
  /** Saldo depois deste lançamento (só lançamentos pagos mexem no saldo) */
  balance_cents: number
}

/**
 * Extrato da conta no período. Recebe TODOS os lançamentos da conta até o fim
 * do período, para calcular o saldo de abertura corretamente.
 */
export function accountStatement(
  transactions: Transaction[],
  account: Pick<Account, 'id' | 'initial_balance_cents'>,
  period: Period,
): { opening_cents: number; closing_cents: number; rows: StatementRow[] } {
  // Pagos entram no dia do pagamento; pendentes aparecem na data prevista
  const sorted = [...transactions]
    .filter((t) => paidDate(t) <= period.to && accountEffect(t, account.id) !== 0)
    .sort((a, b) => paidDate(a).localeCompare(paidDate(b)) || a.created_at.localeCompare(b.created_at))

  let balance = account.initial_balance_cents
  for (const t of sorted) if (paidDate(t) < period.from && t.paid) balance += accountEffect(t, account.id)
  const opening = balance

  const rows: StatementRow[] = []
  for (const t of sorted) {
    if (paidDate(t) < period.from) continue
    const effect = accountEffect(t, account.id)
    if (t.paid) balance += effect
    rows.push({ transaction: t, effect_cents: effect, balance_cents: balance })
  }
  return { opening_cents: opening, closing_cents: balance, rows }
}

/* ------------------------------------------------------------------ */
/* Histórico de faturas de um cartão                                    */
/* ------------------------------------------------------------------ */

export interface InvoiceRow {
  invoice_month: string
  closing_date: string
  due_date: string
  total_cents: number
  paid_cents: number
  remaining_cents: number
  status: InvoiceStatus
}

/** Faturas do cartão cujo vencimento cai no período. */
export function invoiceHistory(
  invoices: CardInvoiceTotals[],
  card: Pick<CreditCard, 'id' | 'closing_day' | 'due_day'>,
  period: Period,
  today: string,
): InvoiceRow[] {
  const byMonth = new Map(invoices.filter((i) => i.credit_card_id === card.id).map((i) => [i.invoice_month, i]))
  return monthsInRange(period)
    .map((m) => {
      const i = byMonth.get(m)
      const total = (i?.purchases_cents ?? 0) - (i?.credits_cents ?? 0)
      const paid = i?.payments_cents ?? 0
      return {
        invoice_month: m,
        closing_date: invoiceClosingDate(m, card),
        due_date: invoiceDueDate(m, card),
        total_cents: total,
        paid_cents: paid,
        remaining_cents: Math.max(total - paid, 0),
        status: invoiceStatus(m, card, { total_cents: total, paid_cents: paid }, today),
      }
    })
    .filter((r) => r.status !== 'empty')
}
