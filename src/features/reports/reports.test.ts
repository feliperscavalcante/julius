import { describe, expect, it } from 'vitest'
import type { Category, Transaction } from '../../types/database'
import {
  accountEffect,
  accountStatement,
  categoryReport,
  invoiceHistory,
  monthlyReport,
  monthsInRange,
  periodFor,
} from './reports'

let seq = 0
function tx(p: Partial<Transaction>): Transaction {
  seq++
  return {
    id: `t${seq}`,
    user_id: 'u',
    kind: 'expense',
    description: 'x',
    amount_cents: 1000,
    date: '2026-12-10',
    paid: true,
    paid_on: null,
    account_id: 'a1',
    transfer_account_id: null,
    credit_card_id: null,
    invoice_month: null,
    category_id: null,
    recurrence: 'none',
    recurrence_group_id: null,
    installment_number: null,
    installment_total: null,
    notes: null,
    created_at: `2026-01-01T00:00:${String(seq).padStart(2, '0')}Z`,
    updated_at: '',
    ...p,
  }
}
const cat = (id: string, name: string, parent_id: string | null = null) =>
  ({ id, name, parent_id, kind: 'expense', icon: null }) as unknown as Category

describe('períodos', () => {
  it('presets a partir de hoje', () => {
    expect(periodFor('this_month', '2026-12-09')).toEqual({ from: '2026-12-01', to: '2026-12-31' })
    expect(periodFor('last_month', '2026-01-15')).toEqual({ from: '2025-12-01', to: '2025-12-31' })
    expect(periodFor('last_3', '2026-12-09')).toEqual({ from: '2026-10-01', to: '2026-12-31' })
    expect(periodFor('this_year', '2026-12-09')).toEqual({ from: '2026-01-01', to: '2026-12-31' })
    expect(periodFor('last_12', '2026-12-09')).toEqual({ from: '2026-01-01', to: '2026-12-31' })
  })

  it('meses do período', () => {
    expect(monthsInRange({ from: '2026-11-15', to: '2027-01-10' })).toEqual(['2026-11-01', '2026-12-01', '2027-01-01'])
  })
})

describe('categoryReport', () => {
  const categories = [
    cat('casa', 'Moradia'),
    cat('aluguel', 'Aluguel', 'casa'),
    cat('luz', 'Luz', 'casa'),
    cat('mercado', 'Mercado'),
  ]
  const period = { from: '2026-12-01', to: '2026-12-31' }

  it('soma por categoria principal, detalha subcategorias e calcula percentuais', () => {
    const { rows, total_cents } = categoryReport(
      [
        tx({ category_id: 'aluguel', amount_cents: 6000 }),
        tx({ category_id: 'luz', amount_cents: 1000 }),
        tx({ category_id: 'casa', amount_cents: 1000 }),
        tx({ category_id: 'mercado', amount_cents: 2000 }),
        tx({ category_id: 'mercado', amount_cents: 9999, date: '2026-11-30' }),
        tx({ kind: 'income', category_id: 'mercado', amount_cents: 9999 }),
      ],
      categories,
      'expense',
      period,
    )
    expect(total_cents).toBe(10000)
    expect(rows.map((r) => [r.name, r.amount_cents, r.count, r.percent])).toEqual([
      ['Moradia', 8000, 3, 80],
      ['Mercado', 2000, 1, 20],
    ])
    expect(rows[0].children.map((c) => [c.name, c.amount_cents])).toEqual([
      ['Aluguel', 6000],
      ['Luz', 1000],
      ['Moradia (geral)', 1000],
    ])
    expect(rows[1].children).toEqual([])
  })
})

describe('monthlyReport', () => {
  it('receitas, despesas, resultado e acumulado por mês', () => {
    const rows = monthlyReport(
      [
        tx({ kind: 'income', amount_cents: 5000, date: '2026-11-05' }),
        tx({ kind: 'expense', amount_cents: 2000, date: '2026-11-20' }),
        tx({ kind: 'expense', amount_cents: 4000, date: '2026-12-01' }),
        tx({ kind: 'transfer', amount_cents: 9999, date: '2026-12-02' }),
      ],
      { from: '2026-11-01', to: '2026-12-31' },
    )
    expect(rows.map((r) => [r.month, r.result_cents, r.accumulated_cents])).toEqual([
      ['2026-11-01', 3000, 3000],
      ['2026-12-01', -4000, -1000],
    ])
  })
})

describe('accountStatement', () => {
  it('pago em outro dia entra no extrato no dia do pagamento', () => {
    const s = accountStatement(
      [
        tx({ kind: 'expense', amount_cents: 9000, date: '2026-11-20', paid_on: '2026-12-09' }),
        tx({ kind: 'expense', amount_cents: 1000, date: '2026-12-02' }),
      ],
      { id: 'a1', initial_balance_cents: 50000 },
      { from: '2026-12-01', to: '2026-12-31' },
    )
    expect(s.opening_cents).toBe(50000)
    expect(s.rows.map((r) => r.balance_cents)).toEqual([49000, 40000])
  })

  it('efeito de cada tipo no saldo', () => {
    expect(accountEffect(tx({ kind: 'income' }), 'a1')).toBe(1000)
    expect(accountEffect(tx({ kind: 'expense' }), 'a1')).toBe(-1000)
    expect(accountEffect(tx({ kind: 'card_payment', credit_card_id: 'k' }), 'a1')).toBe(-1000)
    expect(accountEffect(tx({ kind: 'transfer', transfer_account_id: 'a2' }), 'a1')).toBe(-1000)
    expect(accountEffect(tx({ kind: 'transfer', transfer_account_id: 'a2' }), 'a2')).toBe(1000)
    expect(accountEffect(tx({ kind: 'expense', account_id: null, credit_card_id: 'k' }), 'a1')).toBe(0)
  })

  it('saldo de abertura, linha a linha e de fechamento (pendentes não mexem no saldo)', () => {
    const s = accountStatement(
      [
        tx({ kind: 'income', amount_cents: 50000, date: '2026-11-05' }),
        tx({ kind: 'expense', amount_cents: 99999, date: '2026-11-06', paid: false }),
        tx({ kind: 'expense', amount_cents: 20000, date: '2026-12-03' }),
        tx({ kind: 'expense', amount_cents: 5000, date: '2026-12-04', paid: false }),
        tx({ kind: 'transfer', amount_cents: 10000, date: '2026-12-05', account_id: 'a2', transfer_account_id: 'a1' }),
        tx({ kind: 'expense', amount_cents: 7777, date: '2027-01-02' }),
      ],
      { id: 'a1', initial_balance_cents: 100000 },
      { from: '2026-12-01', to: '2026-12-31' },
    )
    expect(s.opening_cents).toBe(150000)
    expect(s.rows.map((r) => [r.effect_cents, r.balance_cents])).toEqual([
      [-20000, 130000],
      [-5000, 130000],
      [10000, 140000],
    ])
    expect(s.closing_cents).toBe(140000)
  })
})

describe('invoiceHistory', () => {
  it('lista as faturas do período com status, ignorando as vazias', () => {
    const card = { id: 'k1', closing_day: 3, due_day: 10 }
    const rows = invoiceHistory(
      [
        {
          credit_card_id: 'k1',
          user_id: 'u',
          invoice_month: '2026-11-01',
          purchases_cents: 10000,
          credits_cents: 0,
          payments_cents: 10000,
        },
        {
          credit_card_id: 'k1',
          user_id: 'u',
          invoice_month: '2026-12-01',
          purchases_cents: 30000,
          credits_cents: 5000,
          payments_cents: 0,
        },
        {
          credit_card_id: 'k2',
          user_id: 'u',
          invoice_month: '2026-12-01',
          purchases_cents: 99999,
          credits_cents: 0,
          payments_cents: 0,
        },
      ],
      card,
      { from: '2026-10-01', to: '2026-12-31' },
      '2026-12-05',
    )
    expect(rows.map((r) => [r.invoice_month, r.total_cents, r.remaining_cents, r.status])).toEqual([
      ['2026-11-01', 10000, 0, 'paid'],
      ['2026-12-01', 25000, 25000, 'closed'],
    ])
  })
})
