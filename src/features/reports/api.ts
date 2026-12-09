import { useQuery } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import type { Transaction } from '../../types/database'
import { useOwnerId } from '../sharing/DataOwnerContext'

const PAGE = 1000

/**
 * O Supabase devolve no máximo 1000 linhas por consulta. Relatórios de
 * períodos longos podem passar disso, então buscamos página por página.
 */
export async function fetchAllPages(
  build: (from: number, to: number) => PromiseLike<{ data: Transaction[] | null; error: unknown }>,
): Promise<Transaction[]> {
  const all: Transaction[] = []
  for (let start = 0; ; start += PAGE) {
    const { data, error } = await build(start, start + PAGE - 1)
    if (error) throw error
    all.push(...(data ?? []))
    if (!data || data.length < PAGE) return all
  }
}

/** Todos os lançamentos do período (todos os tipos). */
export function useReportTransactions(from: string, to: string) {
  const ownerId = useOwnerId()
  return useQuery({
    queryKey: ['transactions', ownerId, 'report', from, to],
    enabled: !!ownerId && !!from && !!to && from <= to,
    queryFn: () =>
      fetchAllPages((a, b) =>
        supabase
          .from('transactions')
          .select('*')
          .eq('user_id', ownerId!)
          .gte('date', from)
          .lte('date', to)
          .order('date')
          .order('id')
          .range(a, b),
      ),
  })
}

/** Todos os lançamentos que mexem numa conta até uma data (para o saldo do extrato). */
export function useAccountTransactionsUntil(accountId: string, to: string) {
  const ownerId = useOwnerId()
  return useQuery({
    queryKey: ['transactions', ownerId, 'statement', accountId, to],
    enabled: !!ownerId && !!accountId && !!to,
    queryFn: () =>
      fetchAllPages((a, b) =>
        supabase
          .from('transactions')
          .select('*')
          .eq('user_id', ownerId!)
          .or(`account_id.eq.${accountId},transfer_account_id.eq.${accountId}`)
          .or(`date.lte.${to},paid_on.lte.${to}`)
          .order('date')
          .order('id')
          .range(a, b),
      ),
  })
}

/** Todos os lançamentos com data a partir de um dia (para os saldos do resumo). */
export function useTransactionsSince(from: string) {
  const ownerId = useOwnerId()
  return useQuery({
    queryKey: ['transactions', ownerId, 'since', from],
    enabled: !!ownerId && !!from,
    queryFn: () =>
      fetchAllPages((a, b) =>
        supabase
          .from('transactions')
          .select('*')
          .eq('user_id', ownerId!)
          // Inclui contas antigas pagas a partir do dia (mexem no saldo do período)
          .or(`date.gte.${from},paid_on.gte.${from}`)
          .order('date')
          .order('id')
          .range(a, b),
      ),
  })
}

/** Todos os lançamentos pendentes (contas a pagar e a receber), de qualquer data. */
export function useUnpaidTransactions() {
  const ownerId = useOwnerId()
  return useQuery({
    queryKey: ['transactions', ownerId, 'unpaid'],
    enabled: !!ownerId,
    queryFn: () =>
      fetchAllPages((a, b) =>
        supabase
          .from('transactions')
          .select('*')
          .eq('user_id', ownerId!)
          .eq('paid', false)
          .order('date')
          .order('id')
          .range(a, b),
      ),
  })
}
