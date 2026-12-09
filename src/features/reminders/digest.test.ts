import { describe, expect, it } from 'vitest'
import {
  buildDigest,
  daysLate,
  reminderItems,
  reminderWindow,
  todayInSaoPaulo,
  type PendingTransaction,
} from './digest'

const today = '2026-12-09'
const tx = (p: Partial<PendingTransaction>): PendingTransaction => ({
  kind: 'expense',
  description: 'Conta',
  amount_cents: 1000,
  date: today,
  paid: false,
  credit_card_id: null,
  ...p,
})

describe('daysLate e janela', () => {
  it('conta dias atravessando meses', () => {
    expect(daysLate('2026-11-30', '2026-12-02')).toBe(2)
    expect(daysLate('2026-12-11', today)).toBe(-2)
  })
  it('janela vai de 7 dias atrás a 2 dias à frente', () => {
    expect(reminderWindow(today)).toEqual({ from: '2026-12-02', to: '2026-12-11' })
  })
})

describe('reminderItems', () => {
  it('avisa 2 dias antes, no dia e 1, 3 e 7 dias depois', () => {
    const dates = [
      '2026-12-12',
      '2026-12-11',
      '2026-12-10',
      today,
      '2026-12-08',
      '2026-12-07',
      '2026-12-06',
      '2026-12-02',
      '2026-12-01',
    ]
    const items = reminderItems(
      dates.map((date) => tx({ date, description: date })),
      [],
      [],
      today,
    )
    expect(items.map((i) => i.due)).toEqual(['2026-12-02', '2026-12-06', '2026-12-08', today, '2026-12-11'])
  })
  it('ignora pagas, cartão e transferências; inclui receitas', () => {
    const items = reminderItems(
      [
        tx({ paid: true }),
        tx({ credit_card_id: 'c' }),
        tx({ kind: 'transfer' }),
        tx({ kind: 'income', description: 'Salário' }),
      ],
      [],
      [],
      today,
    )
    expect(items).toEqual([{ kind: 'income', description: 'Salário', amount_cents: 1000, due: today }])
  })
  it('faturas com saldo, vencimento pelo dia do cartão', () => {
    const cards = [
      { id: 'n', name: 'Nubank', closing_day: 3, due_day: 11, archived: false },
      { id: 'x', name: 'Antigo', closing_day: 3, due_day: 11, archived: true },
    ]
    const inv = (p: object) => ({
      credit_card_id: 'n',
      invoice_month: '2026-12-01',
      purchases_cents: 50000,
      credits_cents: 0,
      payments_cents: 10000,
      ...p,
    })
    const items = reminderItems(
      [],
      [inv({}), inv({ credit_card_id: 'x' }), inv({ payments_cents: 50000 }), inv({ invoice_month: '2027-01-01' })],
      cards,
      today,
    )
    expect(items).toEqual([{ kind: 'invoice', description: 'Fatura Nubank', amount_cents: 40000, due: '2026-12-11' }])
  })
})

describe('buildDigest', () => {
  it('nada a avisar', () => {
    expect(buildDigest([], today)).toBeNull()
  })
  it('monta título e linhas, com limite', () => {
    const items = reminderItems(
      [
        tx({ date: '2026-12-06', description: 'Água', amount_cents: 8790 }),
        tx({ description: 'Luz', amount_cents: 23450 }),
        tx({ date: '2026-12-11', description: 'Internet' }),
        tx({ date: '2026-12-11', description: 'Escola' }),
        tx({ date: '2026-12-11', description: 'Academia' }),
        tx({ kind: 'income', description: 'Salário' }),
      ],
      [],
      [],
      today,
    )
    const d = buildDigest(items, today)!
    expect(d.title).toBe('Julius · 6 lembretes (1 atrasado)')
    const lines = d.body.split('\n')
    expect(lines[0]).toMatch(/^Vencida há 3 dias: Água R\$\s87,90$/)
    expect(lines[1]).toMatch(/^Vence hoje: Luz R\$\s234,50$/)
    expect(lines[2]).toMatch(/^Receber hoje: Salário/)
    expect(lines.at(-1)).toBe('e mais 2')
  })
  it('esconde valores quando a pessoa oculta valores no app', () => {
    const d = buildDigest([{ kind: 'expense', description: 'Luz', amount_cents: 100, due: today }], today, true)!
    expect(d).toEqual({ title: 'Julius · 1 lembrete', body: 'Vence hoje: Luz', count: 1 })
  })
})

describe('todayInSaoPaulo', () => {
  it('usa o fuso de Brasília', () => {
    expect(todayInSaoPaulo(new Date('2026-12-10T02:30:00Z'))).toBe('2026-12-09')
    expect(todayInSaoPaulo(new Date('2026-12-10T12:00:00Z'))).toBe('2026-12-10')
  })
})
