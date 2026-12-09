import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { throwIfError } from '../../lib/dbErrors'
import { supabase } from '../../lib/supabase'
import type { CardInvoiceTotals, CreditCard, Transaction } from '../../types/database'
import { useOwnerId } from '../sharing/DataOwnerContext'

export type CardInput = Pick<
  CreditCard,
  'name' | 'limit_cents' | 'closing_day' | 'due_day' | 'payment_account_id' | 'color'
> & {
  id?: string
}

export function useCards() {
  const ownerId = useOwnerId()
  return useQuery({
    queryKey: ['cards', ownerId],
    enabled: !!ownerId,
    queryFn: async () =>
      throwIfError(
        await supabase
          .from('credit_cards')
          .select('*')
          .eq('user_id', ownerId!)
          .order('archived')
          .order('sort_order')
          .order('name'),
      ) as CreditCard[],
  })
}

export function invoiceKey(cardId: string, invoiceMonth: string) {
  return `${cardId}|${invoiceMonth}`
}

/** Totais de todas as faturas do usuário, indexados por cartão|mês. */
export function useCardInvoices() {
  const ownerId = useOwnerId()
  return useQuery({
    queryKey: ['invoices', ownerId],
    enabled: !!ownerId,
    queryFn: async () => {
      const rows = throwIfError(
        await supabase.from('credit_card_invoices').select('*').eq('user_id', ownerId!),
      ) as CardInvoiceTotals[]
      return rows
    },
  })
}

/** Lançamentos de uma fatura (compras, estornos e pagamentos). */
export function useInvoiceTransactions(cardId: string, invoiceMonth: string) {
  const ownerId = useOwnerId()
  return useQuery({
    queryKey: ['transactions', ownerId, 'invoice', cardId, invoiceMonth],
    enabled: !!ownerId && !!cardId,
    queryFn: async () =>
      throwIfError(
        await supabase
          .from('transactions')
          .select('*')
          .eq('user_id', ownerId!)
          .eq('credit_card_id', cardId)
          .eq('invoice_month', invoiceMonth)
          .order('date', { ascending: false })
          .order('created_at', { ascending: false }),
      ) as Transaction[],
  })
}

export function useSaveCard() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, ...fields }: CardInput) => {
      if (id) throwIfError(await supabase.from('credit_cards').update(fields).eq('id', id))
      else throwIfError(await supabase.from('credit_cards').insert(fields))
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['cards'] }),
  })
}

export function useSetCardArchived() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, archived }: { id: string; archived: boolean }) =>
      throwIfError(await supabase.from('credit_cards').update({ archived }).eq('id', id)),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['cards'] }),
  })
}

export function useDeleteCard() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => throwIfError(await supabase.from('credit_cards').delete().eq('id', id)),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['cards'] }),
  })
}

/** Resumo calculado a partir dos totais das faturas. */
export function summarizeInvoice(row: CardInvoiceTotals | undefined) {
  const total = (row?.purchases_cents ?? 0) - (row?.credits_cents ?? 0)
  const paid = row?.payments_cents ?? 0
  return { total_cents: total, paid_cents: paid, remaining_cents: Math.max(total - paid, 0) }
}

/** Limite em uso: tudo o que foi comprado e ainda não foi pago, em todas as faturas. */
export function usedLimit(cardId: string, invoices: CardInvoiceTotals[]): number {
  return invoices
    .filter((i) => i.credit_card_id === cardId)
    .reduce((sum, i) => sum + i.purchases_cents - i.credits_cents - i.payments_cents, 0)
}
