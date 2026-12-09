import { describe, expect, it } from 'vitest'
import { addDays, addMonths, firstDayOfMonth, formatMonth, lastDayOfMonth, toIsoDate } from './dates'

describe('addMonths', () => {
  it.each([
    ['2026-12-08', 1, '2027-01-08'],
    ['2027-01-31', 1, '2027-02-28'],
    ['2028-01-31', 1, '2028-02-29'],
    ['2026-03-31', -1, '2026-02-28'],
    ['2026-01-15', -1, '2025-12-15'],
    ['2026-05-10', 12, '2027-05-10'],
    ['2026-05-10', 0, '2026-05-10'],
  ])('%s + %i = %s', (iso, n, expected) => {
    expect(addMonths(iso, n)).toBe(expected)
  })
})

describe('limites do mês', () => {
  it('primeiro e último dia', () => {
    expect(firstDayOfMonth('2026-02-17')).toBe('2026-02-01')
    expect(lastDayOfMonth('2026-02-17')).toBe('2026-02-28')
    expect(lastDayOfMonth('2028-02-01')).toBe('2028-02-29')
    expect(lastDayOfMonth('2026-12-01')).toBe('2026-12-31')
  })
})

describe('formatação', () => {
  it('nome do mês com inicial maiúscula', () => {
    expect(formatMonth('2026-12-01')).toBe('Dezembro de 2026')
  })

  it('toIsoDate usa o fuso local', () => {
    expect(toIsoDate(new Date(2026, 0, 5))).toBe('2026-01-05')
  })
})

describe('addDays', () => {
  it('atravessa meses e anos', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02')
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29')
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
  })
})
