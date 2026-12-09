import { describe, expect, it } from 'vitest'
import type { Category, Transaction } from '../../types/database'
import { activeFilterCount, EMPTY_FILTERS, escapeLike, filterTransactions } from './filters'

const base = {
  user_id: 'u',
  description: 'x',
  amount_cents: 100,
  date: '2026-12-01',
  paid: true,
  paid_on: null,
  account_id: null,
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

const rows: Transaction[] = [
  { ...base, id: 'salario', kind: 'income', account_id: 'a1', category_id: 'sal' },
  { ...base, id: 'aluguel', kind: 'expense', account_id: 'a1', category_id: 'aluguel' },
  {
    ...base,
    id: 'mercado',
    kind: 'expense',
    credit_card_id: 'k1',
    invoice_month: '2027-01-01',
    category_id: 'mercado',
  },
  { ...base, id: 'transf', kind: 'transfer', account_id: 'a1', transfer_account_id: 'a2' },
  { ...base, id: 'fatura', kind: 'card_payment', account_id: 'a1', credit_card_id: 'k1', invoice_month: '2026-12-01' },
]

const cat = (id: string, parent_id: string | null = null) =>
  ({ id, parent_id, kind: 'expense', name: id }) as unknown as Category
const categories = [cat('casa'), cat('aluguel', 'casa'), cat('mercado'), cat('sal')]

const ids = (f: Partial<typeof EMPTY_FILTERS>) =>
  filterTransactions(rows, { ...EMPTY_FILTERS, ...f }, categories).map((t) => t.id)

describe('filterTransactions', () => {
  it('sem filtros devolve tudo', () => {
    expect(ids({})).toHaveLength(5)
  })

  it('por tipo (transferências incluem pagamentos de fatura)', () => {
    expect(ids({ kind: 'expense' })).toEqual(['aluguel', 'mercado'])
    expect(ids({ kind: 'income' })).toEqual(['salario'])
    expect(ids({ kind: 'transfer' })).toEqual(['transf', 'fatura'])
  })

  it('por conta inclui transferências recebidas', () => {
    expect(ids({ source: 'acc:a2' })).toEqual(['transf'])
  })

  it('por cartão', () => {
    expect(ids({ source: 'card:k1' })).toEqual(['mercado', 'fatura'])
  })

  it('categoria principal inclui as subcategorias', () => {
    expect(ids({ categoryId: 'casa' })).toEqual(['aluguel'])
  })

  it('conta os filtros ativos', () => {
    expect(activeFilterCount(EMPTY_FILTERS)).toBe(0)
    expect(activeFilterCount({ kind: 'expense', source: 'acc:a1', categoryId: '' })).toBe(2)
  })
})

describe('escapeLike', () => {
  it('escapa curingas', () => {
    expect(escapeLike('50% off_x')).toBe('50\\% off\\_x')
  })
})
