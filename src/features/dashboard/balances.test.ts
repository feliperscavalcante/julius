import { describe, expect, it } from 'vitest'
import type { Transaction } from '../../types/database'
import { accountBalanceAt, effectOnAccounts, monthBalances } from './balances'

function tx(p: Partial<Transaction>): Transaction {
  return {
    id: Math.random().toString(),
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
    created_at: '',
    updated_at: '',
    ...p,
  } as Transaction
}

const included = new Set(['a1', 'a2'])

describe('effectOnAccounts', () => {
  it('transferência entre contas incluídas não muda o total', () => {
    expect(effectOnAccounts(tx({ kind: 'transfer', account_id: 'a1', transfer_account_id: 'a2' }), included)).toBe(0)
  })
  it('transferência para conta fora do total sai do total', () => {
    expect(effectOnAccounts(tx({ kind: 'transfer', account_id: 'a1', transfer_account_id: 'x' }), included)).toBe(-1000)
  })
  it('compra no cartão não mexe nas contas', () => {
    expect(effectOnAccounts(tx({ account_id: null, credit_card_id: 'k' }), included)).toBe(0)
  })
})

describe('monthBalances', () => {
  // Saldo atual 10.000. Em dezembro: salário pago dia 5 (+5.000), mercado pago dia 8 (−1.000),
  // luz pendente dia 20 (−300), fatura de 2.000 vence dia 15. Aluguel pendente atrasado de novembro (−1.500).
  const fromMonthStart = [
    tx({ kind: 'income', amount_cents: 500000, date: '2026-12-05' }),
    tx({ amount_cents: 100000, date: '2026-12-08' }),
    tx({ amount_cents: 30000, date: '2026-12-20', paid: false }),
  ]
  const unpaid = [
    tx({ amount_cents: 30000, date: '2026-12-20', paid: false }),
    tx({ amount_cents: 150000, date: '2026-11-25', paid: false }),
  ]
  const base = {
    current_cents: 1000000,
    includedIds: included,
    fromMonthStart,
    unpaid,
    invoices: [{ due_date: '2026-12-15', remaining_cents: 200000 }],
    today: '2026-12-09',
  }

  it('mês atual: inicial, hoje e previsto para o fim', () => {
    const b = monthBalances({ ...base, month: '2026-12-01' })
    expect(b.tense).toBe('current')
    expect(b.start_cents).toBe(1000000 - 500000 + 100000) // 6.000
    expect(b.now_cents).toBe(1000000)
    expect(b.projected_cents).toBe(1000000 - 30000 - 150000 - 200000) // 6.200
    expect(b.daily).toHaveLength(31)
    expect(b.daily[7]).toMatchObject({ date: '2026-12-08', cents: 1000000, projected: false })
    expect(b.daily[4]).toMatchObject({ date: '2026-12-05', cents: 1100000 })
    expect(b.daily[14]).toMatchObject({ date: '2026-12-15', projected: true, cents: 1000000 - 150000 - 200000 })
  })

  it('mês passado: inicial e final realizados', () => {
    const b = monthBalances({ ...base, month: '2026-11-01', fromMonthStart })
    expect(b.tense).toBe('past')
    expect(b.now_cents).toBe(600000)
    expect(b.projected_cents).toBeNull()
  })

  it('mês futuro: início e fim previstos', () => {
    const b = monthBalances({ ...base, month: '2027-01-01' })
    expect(b.tense).toBe('future')
    expect(b.now_cents).toBeNull()
    expect(b.start_cents).toBe(620000)
    expect(b.projected_cents).toBe(620000)
  })
})

describe('accountBalanceAt', () => {
  const today = '2026-12-09'
  it('desfaz os pagos depois da data em meses passados', () => {
    const since = [
      tx({ date: '2026-11-20', amount_cents: 500 }),
      tx({ date: '2026-12-02', amount_cents: 1000 }),
      tx({ date: '2026-12-03', kind: 'income', amount_cents: 3000, account_id: 'a2' }),
      tx({ date: '2026-12-04', kind: 'transfer', account_id: 'a2', transfer_account_id: 'a1', amount_cents: 200 }),
    ]
    // a1 hoje = 10000; depois de 30/11: -1000 e +200
    expect(accountBalanceAt('a1', 10000, since, [], '2026-11-30', today)).toBe(10800)
  })
  it('soma pendentes da própria conta no futuro', () => {
    const unpaid = [
      tx({ date: '2027-01-05', paid: false, amount_cents: 700 }),
      tx({ date: '2027-02-05', paid: false, amount_cents: 900 }),
      tx({ date: '2027-01-06', paid: false, amount_cents: 400, account_id: 'a2' }),
    ]
    expect(accountBalanceAt('a1', 10000, [], unpaid, '2027-01-31', today)).toBe(9300)
  })
})

describe('data de pagamento', () => {
  const today = '2026-12-09'
  it('conta de novembro paga em dezembro mexe no saldo em dezembro', () => {
    const since = [tx({ date: '2026-11-20', paid_on: '2026-12-09', amount_cents: 9000 })]
    // Fim de novembro: a conta ainda não tinha sido paga, então o saldo era maior
    expect(accountBalanceAt('a1', 10000, since, [], '2026-11-30', today)).toBe(19000)
    const nov = monthBalances({
      current_cents: 10000,
      includedIds: included,
      fromMonthStart: since,
      unpaid: [],
      invoices: [],
      month: '2026-11-01',
      today,
    })
    expect(nov.now_cents).toBe(19000)
  })
})
