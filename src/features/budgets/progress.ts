import { firstDayOfMonth, lastDayOfMonth } from '../../lib/dates'
import type { Category, Transaction } from '../../types/database'

export interface Budget {
  id: string
  user_id: string
  category_id: string
  month: string
  amount_cents: number
  created_at: string
  updated_at: string
}

export type BudgetLevel = 'ok' | 'warning' | 'over'

export interface BudgetRow {
  budget: Budget
  category: Category | undefined
  spent_cents: number
  /** Pode passar de 100 */
  percent: number
  remaining_cents: number
  level: BudgetLevel
}

/** A partir de 80% o orçamento entra em alerta; acima de 100%, estourado. */
export const WARNING_PERCENT = 80

export function budgetLevel(percent: number): BudgetLevel {
  if (percent > 100) return 'over'
  if (percent >= WARNING_PERCENT) return 'warning'
  return 'ok'
}

/**
 * Gasto de cada orçamento no mês: despesas (em conta ou cartão, pela data)
 * da categoria principal e das subcategorias dela.
 */
export function budgetProgress(
  budgets: Budget[],
  transactions: Transaction[],
  categories: Category[],
  month: string,
): { rows: BudgetRow[]; total_budget_cents: number; total_spent_cents: number } {
  const from = firstDayOfMonth(month)
  const to = lastDayOfMonth(month)
  const byId = new Map(categories.map((c) => [c.id, c]))
  const spentByRoot = new Map<string, number>()

  for (const t of transactions) {
    if (t.kind !== 'expense' || !t.category_id || t.date < from || t.date > to) continue
    const c = byId.get(t.category_id)
    const root = c ? (c.parent_id ?? c.id) : t.category_id
    spentByRoot.set(root, (spentByRoot.get(root) ?? 0) + t.amount_cents)
  }

  const rows = budgets
    .filter((b) => b.month === from)
    .map((budget) => {
      const spent = spentByRoot.get(budget.category_id) ?? 0
      const percent = budget.amount_cents > 0 ? (spent / budget.amount_cents) * 100 : 0
      return {
        budget,
        category: byId.get(budget.category_id),
        spent_cents: spent,
        percent,
        remaining_cents: budget.amount_cents - spent,
        level: budgetLevel(percent),
      }
    })
    .sort((a, b) => b.percent - a.percent)

  return {
    rows,
    total_budget_cents: rows.reduce((s, r) => s + r.budget.amount_cents, 0),
    total_spent_cents: rows.reduce((s, r) => s + r.spent_cents, 0),
  }
}
