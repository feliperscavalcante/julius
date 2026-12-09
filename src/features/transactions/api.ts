import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { firstDayOfMonth, lastDayOfMonth } from '../../lib/dates'
import { throwIfError } from '../../lib/dbErrors'
import { supabase } from '../../lib/supabase'
import type { NewTransaction, Transaction } from '../../types/database'
import { useAuth } from '../auth/AuthContext'
import { escapeLike } from './filters'
import type { HistoryItem } from './suggestions'
import { useOwnerId } from '../sharing/DataOwnerContext'

/** Em séries (fixos e parcelados): só este lançamento ou este e os seguintes. */
export type SeriesScope = 'one' | 'future'

/** Lançamentos do usuário cuja data cai no mês informado. */
export function useMonthTransactions(month: string) {
  const ownerId = useOwnerId()
  const from = firstDayOfMonth(month)
  const to = lastDayOfMonth(month)
  return useQuery({
    queryKey: ['transactions', ownerId, from],
    enabled: !!ownerId,
    queryFn: async () =>
      throwIfError(
        await supabase
          .from('transactions')
          .select('*')
          .eq('user_id', ownerId!)
          .gte('date', from)
          .lte('date', to)
          .order('date', { ascending: false })
          .order('created_at', { ascending: false }),
      ) as Transaction[],
  })
}

/** Busca por descrição em todos os meses (até 100 resultados, mais recentes primeiro). */
export function useSearchTransactions(text: string) {
  const ownerId = useOwnerId()
  const term = text.trim()
  return useQuery({
    queryKey: ['transactions', ownerId, 'search', term.toLowerCase()],
    enabled: !!ownerId && term.length >= 2,
    queryFn: async () =>
      throwIfError(
        await supabase
          .from('transactions')
          .select('*')
          .eq('user_id', ownerId!)
          .ilike('description', `%${escapeLike(term)}%`)
          .order('date', { ascending: false })
          .limit(100),
      ) as Transaction[],
  })
}

/** Lançamentos do usuário entre duas datas (inclusive). */
export function useTransactionsRange(from: string, to: string) {
  const ownerId = useOwnerId()
  return useQuery({
    queryKey: ['transactions', ownerId, 'range', from, to],
    enabled: !!ownerId,
    queryFn: async () =>
      throwIfError(
        await supabase
          .from('transactions')
          .select('*')
          .eq('user_id', ownerId!)
          .gte('date', from)
          .lte('date', to)
          .in('kind', ['income', 'expense']),
      ) as Transaction[],
  })
}

function useInvalidateFinancials() {
  const qc = useQueryClient()
  return () => {
    void qc.invalidateQueries({ queryKey: ['transactions'] })
    void qc.invalidateQueries({ queryKey: ['balances'] })
    void qc.invalidateQueries({ queryKey: ['invoices'] })
  }
}

/** Insere todas as linhas de uma vez (uma única operação no banco). */
export function useCreateTransactions() {
  const invalidate = useInvalidateFinancials()
  return useMutation({
    mutationFn: async (rows: NewTransaction[]) => throwIfError(await supabase.from('transactions').insert(rows)),
    onSuccess: invalidate,
  })
}

/** Campos que podem ser propagados para os próximos lançamentos da série. */
const SERIES_FIELDS = ['description', 'category_id', 'account_id', 'transfer_account_id', 'notes'] as const

export function useUpdateTransaction() {
  const invalidate = useInvalidateFinancials()
  return useMutation({
    mutationFn: async ({
      original,
      changes,
      scope,
    }: {
      original: Transaction
      changes: Partial<NewTransaction>
      scope: SeriesScope
    }) => {
      // Sempre atualiza o próprio lançamento com tudo o que mudou
      throwIfError(await supabase.from('transactions').update(changes).eq('id', original.id))

      if (scope === 'future' && original.recurrence_group_id) {
        const propagated: Partial<NewTransaction> = {}
        for (const field of SERIES_FIELDS) {
          if (field in changes) Object.assign(propagated, { [field]: changes[field] })
        }
        // Valor só se propaga em fixos. Em parcelados cada parcela tem o seu.
        if (original.recurrence === 'fixed' && changes.amount_cents !== undefined) {
          propagated.amount_cents = changes.amount_cents
        }
        if (Object.keys(propagated).length > 0) {
          throwIfError(
            await supabase
              .from('transactions')
              .update(propagated)
              .eq('recurrence_group_id', original.recurrence_group_id)
              .gt('date', original.date),
          )
        }
      }
    },
    onSuccess: invalidate,
  })
}

export function useSetPaid() {
  const invalidate = useInvalidateFinancials()
  return useMutation({
    mutationFn: async ({ id, paid, paid_on }: { id: string; paid: boolean; paid_on?: string }) =>
      throwIfError(
        await supabase
          .from('transactions')
          .update({ paid, paid_on: paid ? (paid_on ?? null) : null })
          .eq('id', id),
      ),
    onSuccess: invalidate,
  })
}

export function useDeleteTransaction() {
  const invalidate = useInvalidateFinancials()
  return useMutation({
    /** Apaga e devolve as linhas apagadas, para permitir "Desfazer". */
    mutationFn: async ({ original, scope }: { original: Transaction; scope: SeriesScope }) => {
      const query =
        scope === 'future' && original.recurrence_group_id
          ? supabase
              .from('transactions')
              .delete()
              .eq('recurrence_group_id', original.recurrence_group_id)
              .gte('date', original.date)
          : supabase.from('transactions').delete().eq('id', original.id)
      return (throwIfError(await query.select()) ?? []) as Transaction[]
    },
    onSuccess: invalidate,
  })
}

/** Recoloca lançamentos apagados, com os mesmos ids (usado pelo "Desfazer"). */
export function useRestoreTransactions() {
  const invalidate = useInvalidateFinancials()
  return useMutation({
    mutationFn: async (rows: Transaction[]) => throwIfError(await supabase.from('transactions').insert(rows)),
    onSuccess: invalidate,
  })
}

/** Últimos 500 lançamentos (só os campos usados nas sugestões). */
export function useDescriptionHistory() {
  const { user } = useAuth()
  return useQuery({
    queryKey: ['transactions', user?.id, 'history'],
    enabled: !!user,
    staleTime: 10 * 60_000,
    queryFn: async () =>
      throwIfError(
        await supabase
          .from('transactions')
          .select('description, kind, category_id, date')
          .eq('user_id', user!.id)
          .in('kind', ['income', 'expense'])
          .order('date', { ascending: false })
          .limit(500),
      ) as HistoryItem[],
  })
}
