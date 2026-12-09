import { describe, expect, it } from 'vitest'
import type { Category, Transaction } from '../../types/database'
import {
  cardLimitTotals,
  expensesByCategory,
  expensesByRecurrence,
  futureInstallments,
  monthlyTotals,
  projectedBalance,
} from './metrics'

function tx(partial: Partial<Transaction>): Transaction {
  return {
    id: Math.random().toString(),
    user_id: 'u',
    kind: 'expense',
    description: 'x',
    amount_cents: 1000,
    date: '2026-12-10',
    paid: true,
    paid_on: null,
    account_id: 'a',
    transfer_account_id: null,
    credit_card_id: null,
    invoice_month: null,
    category_id: null,
    recurrence: 'none',
    recurrence_group_id: null,
    installment_number: null,
    installment_total: null,
    notes: null,
    created_at: '',
    updated_at: '',
    ...partial,
  }
}

function cat(id: string, name: string, parent_id: string | null = null): Category {
  return {
    id,
    user_id: 'u',
    parent_id,
    name,
    kind: 'expense',
    color: '#000000',
    icon: null,
    archived: false,
    sort_order: 0,
    created_at: '',
    updated_at: '',
  }
}

describe('monthlyTotals', () => {
  it('soma receitas e despesas por mês e ignora transferências e pagamentos de fatura', () => {
    const rows = monthlyTotals(
      [
        tx({ kind: 'income', amount_cents: 5000, date: '2026-12-01' }),
        tx({ kind: 'expense', amount_cents: 2000, date: '2026-12-15' }),
        tx({ kind: 'expense', amount_cents: 700, date: '2026-11-30', credit_card_id: 'k', account_id: null }),
        tx({ kind: 'transfer', amount_cents: 9999, date: '2026-12-02' }),
        tx({ kind: 'card_payment', amount_cents: 9999, date: '2026-12-03' }),
        tx({ kind: 'expense', amount_cents: 1, date: '2026-01-01' }), // fora da janela
      ],
      '2026-12-09',
      3,
    )
    expect(rows).toEqual([
      { month: '2026-10-01', income_cents: 0, expense_cents: 0 },
      { month: '2026-11-01', income_cents: 0, expense_cents: 700 },
      { month: '2026-12-01', income_cents: 5000, expense_cents: 2000 },
    ])
  })
})

describe('expensesByCategory', () => {
  const categories = [cat('casa', 'Moradia'), cat('aluguel', 'Aluguel', 'casa'), cat('mercado', 'Mercado')]

  it('soma subcategorias na principal e ordena do maior para o menor', () => {
    const slices = expensesByCategory(
      [
        tx({ category_id: 'aluguel', amount_cents: 150000 }),
        tx({ category_id: 'casa', amount_cents: 10000 }),
        tx({ category_id: 'mercado', amount_cents: 50000 }),
        tx({ category_id: null, amount_cents: 3000 }),
        tx({ kind: 'income', category_id: 'mercado', amount_cents: 99999 }),
        tx({ category_id: 'mercado', amount_cents: 99999, date: '2026-11-30' }),
      ],
      categories,
      '2026-12-01',
    )
    expect(slices.map((s) => [s.name, s.amount_cents])).toEqual([
      ['Moradia', 160000],
      ['Mercado', 50000],
      ['Sem categoria', 3000],
    ])
  })

  it('agrupa o excedente em "Outras"', () => {
    const many = Array.from({ length: 8 }, (_, i) => cat(`c${i}`, `C${i}`))
    const slices = expensesByCategory(
      many.map((c, i) => tx({ category_id: c.id, amount_cents: (i + 1) * 100 })),
      many,
      '2026-12-01',
      6,
    )
    expect(slices).toHaveLength(7)
    expect(slices[6]).toMatchObject({ name: 'Outras', amount_cents: 100 + 200 })
  })
})

describe('projectedBalance', () => {
  it('considera pendentes em conta e faturas a vencer, ignorando cartão e meses seguintes', () => {
    const value = projectedBalance(
      100000,
      [
        tx({ kind: 'income', paid: false, amount_cents: 50000 }),
        tx({ kind: 'expense', paid: false, amount_cents: 20000 }),
        tx({ kind: 'expense', paid: true, amount_cents: 99999 }),
        tx({ kind: 'expense', paid: false, amount_cents: 99999, credit_card_id: 'k', account_id: null }),
        tx({ kind: 'expense', paid: false, amount_cents: 99999, date: '2027-01-02' }),
      ],
      '2026-12-01',
      30000,
    )
    expect(value).toBe(100000 + 50000 - 20000 - 30000)
  })
})

describe('expensesByRecurrence', () => {
  it('separa fixas, parceladas e avulsas só do mês', () => {
    const rows = [
      tx({ recurrence: 'fixed', amount_cents: 100 }),
      tx({ recurrence: 'installment', amount_cents: 200 }),
      tx({ amount_cents: 300 }),
      tx({ kind: 'income', amount_cents: 999 }),
      tx({ date: '2027-01-01', amount_cents: 999 }),
    ]
    expect(expensesByRecurrence(rows, '2026-12-01')).toEqual({
      fixed_cents: 100,
      installment_cents: 200,
      single_cents: 300,
    })
  })
})

describe('futureInstallments', () => {
  it('soma parcelas depois do mês e acha a última', () => {
    const rows = [
      tx({ recurrence: 'installment', recurrence_group_id: 'g1', date: '2026-12-10' }),
      tx({ recurrence: 'installment', recurrence_group_id: 'g1', date: '2027-01-10' }),
      tx({ recurrence: 'installment', recurrence_group_id: 'g1', date: '2027-02-10' }),
      tx({ recurrence: 'installment', recurrence_group_id: 'g2', date: '2027-04-03', amount_cents: 500 }),
      tx({ recurrence: 'fixed', date: '2027-01-10' }),
    ]
    expect(futureInstallments(rows, '2026-12-01')).toEqual({
      total_cents: 2500,
      purchases: 2,
      last_month: '2027-04-01',
    })
  })
  it('sem parcelas futuras', () => {
    expect(futureInstallments([], '2026-12-01')).toEqual({ total_cents: 0, purchases: 0, last_month: null })
  })
})

describe('cardLimitTotals', () => {
  it('ignora cartões sem limite e uso negativo', () => {
    expect(
      cardLimitTotals([
        { limit_cents: 1000, used_cents: 400 },
        { limit_cents: 0, used_cents: 50 },
        { limit_cents: 500, used_cents: -20 },
      ]),
    ).toEqual({ limit_cents: 1500, used_cents: 400, available_cents: 1100 })
  })
})
