import { addMonths, firstDayOfMonth, lastDayOfMonth } from '../../lib/dates'
import type { Category, Transaction } from '../../types/database'

/** Receitas e despesas contam pela data (competência). Transferências e pagamentos de fatura não entram. */
function isIncome(t: Transaction) {
  return t.kind === 'income'
}
function isExpense(t: Transaction) {
  return t.kind === 'expense'
}

export interface MonthTotals {
  month: string
  income_cents: number
  expense_cents: number
}

/** Totais dos últimos `count` meses, terminando em `lastMonth` (inclusive). */
export function monthlyTotals(transactions: Transaction[], lastMonth: string, count: number): MonthTotals[] {
  const months = Array.from({ length: count }, (_, i) => addMonths(firstDayOfMonth(lastMonth), i - (count - 1)))
  const totals = new Map(months.map((m) => [m, { month: m, income_cents: 0, expense_cents: 0 }]))
  for (const t of transactions) {
    const row = totals.get(firstDayOfMonth(t.date))
    if (!row) continue
    if (isIncome(t)) row.income_cents += t.amount_cents
    else if (isExpense(t)) row.expense_cents += t.amount_cents
  }
  return months.map((m) => totals.get(m)!)
}

export interface CategorySlice {
  id: string | null
  name: string
  icon: string | null
  amount_cents: number
}

/**
 * Despesas do mês por categoria principal (subcategorias somam na principal).
 * Retorna as `top` maiores e junta o resto em "Outras".
 */
export function expensesByCategory(
  transactions: Transaction[],
  categories: Category[],
  month: string,
  top = 6,
): CategorySlice[] {
  const from = firstDayOfMonth(month)
  const to = lastDayOfMonth(month)
  const byId = new Map(categories.map((c) => [c.id, c]))
  const sums = new Map<string | null, number>()

  for (const t of transactions) {
    if (!isExpense(t) || t.date < from || t.date > to) continue
    const category = t.category_id ? byId.get(t.category_id) : undefined
    const rootId = category ? (category.parent_id ?? category.id) : null
    sums.set(rootId, (sums.get(rootId) ?? 0) + t.amount_cents)
  }

  const slices: CategorySlice[] = [...sums.entries()]
    .map(([id, amount]) => {
      const c = id ? byId.get(id) : undefined
      return { id, name: c?.name ?? 'Sem categoria', icon: c?.icon ?? null, amount_cents: amount }
    })
    .sort((a, b) => b.amount_cents - a.amount_cents)

  if (slices.length <= top) return slices
  const rest = slices.slice(top).reduce((s, c) => s + c.amount_cents, 0)
  return [...slices.slice(0, top), { id: 'outras', name: 'Outras', icon: null, amount_cents: rest }]
}

/**
 * Saldo previsto no fim do mês: saldo atual
 * + receitas pendentes em conta - despesas pendentes em conta (até o fim do mês)
 * - o que falta pagar das faturas que vencem até o fim do mês.
 */
export function projectedBalance(
  currentBalance: number,
  monthTransactions: Transaction[],
  month: string,
  invoicesDueRemaining: number,
): number {
  const to = lastDayOfMonth(month)
  let delta = 0
  for (const t of monthTransactions) {
    if (t.paid || t.credit_card_id || t.date > to) continue
    if (isIncome(t)) delta += t.amount_cents
    else if (isExpense(t)) delta -= t.amount_cents
  }
  return currentBalance + delta - invoicesDueRemaining
}
