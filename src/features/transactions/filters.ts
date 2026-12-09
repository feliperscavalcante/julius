import type { Category, Transaction } from '../../types/database'

export type KindFilter = 'all' | 'income' | 'expense' | 'transfer'

export interface TransactionFilters {
  kind: KindFilter
  /** "acc:<id>", "card:<id>" ou "" para todas */
  source: string
  /** id da categoria; uma categoria principal inclui as subcategorias. "" para todas */
  categoryId: string
}

export const EMPTY_FILTERS: TransactionFilters = { kind: 'all', source: '', categoryId: '' }

export function activeFilterCount(f: TransactionFilters): number {
  return (f.kind !== 'all' ? 1 : 0) + (f.source ? 1 : 0) + (f.categoryId ? 1 : 0)
}

export function filterTransactions(rows: Transaction[], f: TransactionFilters, categories: Category[]): Transaction[] {
  const categoryIds = f.categoryId
    ? new Set([f.categoryId, ...categories.filter((c) => c.parent_id === f.categoryId).map((c) => c.id)])
    : null
  const [sourceType, sourceId] = f.source.split(':')

  return rows.filter((t) => {
    if (f.kind === 'transfer' && t.kind !== 'transfer' && t.kind !== 'card_payment') return false
    if ((f.kind === 'income' || f.kind === 'expense') && t.kind !== f.kind) return false
    if (categoryIds && !(t.category_id && categoryIds.has(t.category_id))) return false
    if (sourceType === 'acc' && t.account_id !== sourceId && t.transfer_account_id !== sourceId) return false
    if (sourceType === 'card' && t.credit_card_id !== sourceId) return false
    return true
  })
}

/** Escapa os curingas do LIKE do Postgres para buscar o texto literalmente. */
export function escapeLike(text: string): string {
  return text.replace(/[\\%_]/g, (c) => `\\${c}`)
}
