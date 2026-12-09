import { describe, expect, it } from 'vitest'
import type { Category, Transaction } from '../../types/database'
import { budgetLevel, budgetProgress, type Budget } from './progress'

const cat = (id: string, parent_id: string | null = null) =>
  ({ id, parent_id, kind: 'expense', name: id }) as unknown as Category
const categories = [cat('casa'), cat('aluguel', 'casa'), cat('mercado'), cat('lazer')]
const budget = (category_id: string, amount_cents: number, month = '2026-12-01') =>
  ({ id: `b-${category_id}-${month}`, category_id, month, amount_cents }) as Budget
const tx = (category_id: string, amount_cents: number, date = '2026-12-10', kind: Transaction['kind'] = 'expense') =>
  ({ id: Math.random().toString(), kind, category_id, amount_cents, date }) as Transaction

describe('budgetLevel', () => {
  it('ok, alerta a partir de 80% e estourado acima de 100%', () => {
    expect(budgetLevel(79.9)).toBe('ok')
    expect(budgetLevel(80)).toBe('warning')
    expect(budgetLevel(100)).toBe('warning')
    expect(budgetLevel(100.1)).toBe('over')
  })
})

describe('budgetProgress', () => {
  it('soma subcategorias, ignora outros meses, receitas e categorias sem orçamento', () => {
    const { rows, total_budget_cents, total_spent_cents } = budgetProgress(
      [budget('casa', 200000), budget('mercado', 50000), budget('mercado', 99999, '2026-11-01')],
      [
        tx('aluguel', 150000),
        tx('casa', 10000),
        tx('mercado', 45000),
        tx('mercado', 99999, '2026-11-30'),
        tx('mercado', 99999, '2026-12-05', 'income'),
        tx('lazer', 30000),
      ],
      categories,
      '2026-12-01',
    )
    expect(rows.map((r) => [r.budget.category_id, r.spent_cents, r.percent, r.level])).toEqual([
      ['mercado', 45000, 90, 'warning'],
      ['casa', 160000, 80, 'warning'],
    ])
    expect(total_budget_cents).toBe(250000)
    expect(total_spent_cents).toBe(205000)
  })

  it('estourado fica com saldo negativo', () => {
    const { rows } = budgetProgress([budget('lazer', 10000)], [tx('lazer', 15000)], categories, '2026-12-01')
    expect(rows[0]).toMatchObject({ level: 'over', remaining_cents: -5000, percent: 150 })
  })
})
