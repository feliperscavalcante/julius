import type { Transaction } from '../../types/database'

/** Tipos do botão "+": a despesa no cartão é uma despesa com cartão no lugar da conta. */
export type TxMode = 'expense' | 'income' | 'transfer' | 'card'

export interface ModeMeta {
  label: string
  title: string
  subtitle?: string
  /** Botão Salvar e chaves ligadas */
  solid: string
  /** Texto e ícones de destaque */
  text: string
  /** Chave (Toggle) ligada */
  toggle: string
}

// Cores fixas (não seguem a cor de destaque): o tipo precisa ser reconhecido de relance.
export const MODE_META: Record<TxMode, ModeMeta> = {
  expense: {
    label: 'Despesa',
    title: 'despesa',
    solid: 'bg-red-500 text-white',
    text: 'text-red-500',
    toggle: 'peer-checked:bg-red-500',
  },
  income: {
    label: 'Receita',
    title: 'receita',
    solid: 'bg-emerald-500 text-white',
    text: 'text-emerald-500',
    toggle: 'peer-checked:bg-emerald-500',
  },
  transfer: {
    label: 'Transferência',
    title: 'transferência',
    solid: 'bg-amber-400 text-[#2a1a00]',
    text: 'text-amber-500',
    toggle: 'peer-checked:bg-amber-400',
  },
  card: {
    label: 'Despesa no cartão',
    title: 'despesa',
    subtitle: 'Cartão de crédito',
    solid: 'bg-sky-600 text-white',
    text: 'text-sky-600',
    toggle: 'peer-checked:bg-sky-600',
  },
}

export function modeOf(t: Pick<Transaction, 'kind' | 'credit_card_id'>): TxMode {
  if (t.kind === 'income') return 'income'
  if (t.kind === 'transfer') return 'transfer'
  return t.credit_card_id ? 'card' : 'expense'
}
