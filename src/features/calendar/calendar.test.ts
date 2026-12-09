import { describe, expect, it } from 'vitest'
import type { Transaction } from '../../types/database'
import { calendarWeeks, dayMarks } from './calendar'

const base = {
  id: 'x',
  user_id: 'u',
  description: 'x',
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
} as const

describe('calendarWeeks', () => {
  it('dezembro de 2026 começa numa terça', () => {
    const w = calendarWeeks('2026-12-01')
    expect(w[0]).toEqual([null, null, '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05'])
    expect(w.flat().filter(Boolean)).toHaveLength(31)
    expect(w.every((week) => week.length === 7)).toBe(true)
  })
  it('fevereiro de 2026 cabe em 4 semanas', () => {
    expect(calendarWeeks('2026-02-01')).toHaveLength(4)
  })
})

describe('dayMarks', () => {
  it('soma receitas e despesas, marca pendentes e faturas', () => {
    const tx = (p: Partial<Transaction>) =>
      ({ ...base, kind: 'expense', amount_cents: 100, date: '2026-12-05', paid: true, ...p }) as Transaction
    const m = dayMarks(
      [
        tx({}),
        tx({ kind: 'income', amount_cents: 500 }),
        tx({ paid: false }),
        tx({ kind: 'transfer', amount_cents: 999 }),
        tx({ date: '2026-12-06', paid: false, credit_card_id: 'c' }),
      ],
      ['2026-12-10'],
    )
    expect(m.get('2026-12-05')).toEqual({ income_cents: 500, expense_cents: 200, pending: true, invoice: false })
    expect(m.get('2026-12-06')?.pending).toBe(false)
    expect(m.get('2026-12-10')?.invoice).toBe(true)
  })
})
