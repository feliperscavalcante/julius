import { describe, expect, it } from 'vitest'
import { buildSeries, FIXED_MONTHS_AHEAD, type SeriesInput } from './series'

const base: SeriesInput['base'] = {
  kind: 'expense',
  description: 'Teste',
  amount_cents: 100000,
  date: '2027-01-31',
  paid: true,
  paid_on: null,
  account_id: 'conta',
  transfer_account_id: null,
  credit_card_id: null,
  invoice_month: null,
  category_id: null,
  notes: null,
}

const newId = () => 'grupo'

describe('buildSeries', () => {
  it('lançamento único', () => {
    const rows = buildSeries({ base, recurrence: 'none' })
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ recurrence: 'none', recurrence_group_id: null, paid: true })
  })

  it('parcelado divide o total e avança os meses', () => {
    const rows = buildSeries({ base, recurrence: 'installment', installments: 3, newId })
    expect(rows.map((r) => r.amount_cents)).toEqual([33334, 33333, 33333])
    expect(rows.map((r) => r.date)).toEqual(['2027-01-31', '2027-02-28', '2027-03-31'])
    expect(rows.map((r) => r.installment_number)).toEqual([1, 2, 3])
    expect(rows.every((r) => r.installment_total === 3 && r.recurrence_group_id === 'grupo')).toBe(true)
    expect(rows.map((r) => r.paid)).toEqual([true, false, false])
  })

  it('parcelado no cartão avança também o mês da fatura', () => {
    const rows = buildSeries({
      base: { ...base, account_id: null, credit_card_id: 'cartao', invoice_month: '2027-12-01' },
      recurrence: 'installment',
      installments: 2,
      newId,
    })
    expect(rows.map((r) => r.invoice_month)).toEqual(['2027-12-01', '2028-01-01'])
    expect(rows.every((r) => r.paid)).toBe(true)
  })

  it('fixo repete o mesmo valor', () => {
    const rows = buildSeries({ base, recurrence: 'fixed', newId })
    expect(rows).toHaveLength(FIXED_MONTHS_AHEAD)
    expect(rows.every((r) => r.amount_cents === 100000 && r.recurrence === 'fixed')).toBe(true)
    expect(rows[1].date).toBe('2027-02-28')
    expect(rows[2].date).toBe('2027-03-31')
  })

  it('rejeita parcelamento inválido', () => {
    expect(() => buildSeries({ base, recurrence: 'installment', installments: 1 })).toThrow()
    expect(() => buildSeries({ base, recurrence: 'installment', installments: 121 })).toThrow()
  })
})
