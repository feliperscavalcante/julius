/**
 * Tipos das tabelas do banco (espelham supabase/migrations).
 * Valores *_cents são centavos inteiros. Datas "date" vêm como "YYYY-MM-DD".
 */

export type AccountType = 'checking' | 'savings' | 'wallet' | 'investment' | 'other'
export type CategoryKind = 'income' | 'expense'
export type TransactionKind = 'income' | 'expense' | 'transfer' | 'card_payment'
export type RecurrenceType = 'none' | 'fixed' | 'installment'

export interface Account {
  id: string
  user_id: string
  name: string
  type: AccountType
  initial_balance_cents: number
  color: string
  icon: string | null
  include_in_total: boolean
  archived: boolean
  sort_order: number
  created_at: string
  updated_at: string
}

export interface AccountBalance {
  account_id: string
  user_id: string
  balance_cents: number
}

export interface Category {
  id: string
  user_id: string
  parent_id: string | null
  name: string
  kind: CategoryKind
  color: string
  icon: string | null
  archived: boolean
  sort_order: number
  created_at: string
  updated_at: string
}

export interface CreditCard {
  id: string
  user_id: string
  name: string
  limit_cents: number
  closing_day: number
  due_day: number
  payment_account_id: string | null
  color: string
  icon: string | null
  archived: boolean
  sort_order: number
  created_at: string
  updated_at: string
}

export interface Goal {
  id: string
  user_id: string
  name: string
  target_cents: number
  target_date: string | null
  account_id: string | null
  color: string
  icon: string | null
  achieved_at: string | null
  created_at: string
  updated_at: string
}

export interface CardInvoiceTotals {
  credit_card_id: string
  user_id: string
  invoice_month: string
  purchases_cents: number
  credits_cents: number
  payments_cents: number
}

export interface Transaction {
  id: string
  user_id: string
  kind: TransactionKind
  description: string
  amount_cents: number
  date: string
  paid: boolean
  /** Dia em que foi pago/recebido (saldos e extrato); null se pendente */
  paid_on: string | null
  account_id: string | null
  transfer_account_id: string | null
  credit_card_id: string | null
  invoice_month: string | null
  category_id: string | null
  recurrence: RecurrenceType
  recurrence_group_id: string | null
  installment_number: number | null
  installment_total: number | null
  notes: string | null
  created_at: string
  updated_at: string
}

export type NewTransaction = Omit<Transaction, 'id' | 'user_id' | 'created_at' | 'updated_at'>

export const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  checking: 'Conta corrente',
  savings: 'Poupança',
  wallet: 'Carteira',
  investment: 'Investimento',
  other: 'Outra',
}

export const KIND_LABELS: Record<TransactionKind, string> = {
  income: 'Receita',
  expense: 'Despesa',
  transfer: 'Transferência',
  card_payment: 'Pagamento de fatura',
}
