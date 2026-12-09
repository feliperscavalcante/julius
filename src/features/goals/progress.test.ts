import { describe, expect, it } from 'vitest'
import { goalProgress, monthsUntil } from './progress'

describe('monthsUntil', () => {
  it('conta o mês atual', () => {
    expect(monthsUntil('2026-12-09', '2026-12-31')).toBe(1)
    expect(monthsUntil('2026-12-09', '2027-07-15')).toBe(8)
  })
})

describe('goalProgress', () => {
  const goal = { target_cents: 800000, target_date: '2027-07-31' }

  it('em andamento: percentual, falta e quanto guardar por mês', () => {
    const p = goalProgress(goal, 200000, '2026-12-09')
    expect(p).toMatchObject({ status: 'in_progress', percent: 25, remaining_cents: 600000, months_left: 8 })
    expect(p.per_month_cents).toBe(75000)
  })

  it('arredonda o valor mensal para cima', () => {
    expect(goalProgress({ target_cents: 1000, target_date: '2027-02-01' }, 0, '2026-12-09').per_month_cents).toBe(334)
  })

  it('atingido quando o saldo alcança a meta', () => {
    expect(goalProgress(goal, 900000, '2026-12-09')).toMatchObject({
      status: 'achieved',
      percent: 100,
      remaining_cents: 0,
    })
  })

  it('saldo negativo conta como zero', () => {
    expect(goalProgress(goal, -5000, '2026-12-09')).toMatchObject({ saved_cents: 0, percent: 0 })
  })

  it('sem data e com data vencida', () => {
    expect(goalProgress({ ...goal, target_date: null }, 0, '2026-12-09').status).toBe('no_date')
    expect(goalProgress(goal, 0, '2027-08-01').status).toBe('overdue')
  })
})
