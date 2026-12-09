import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { firstDayOfMonth } from '../../lib/dates'
import { throwIfError } from '../../lib/dbErrors'
import { supabase } from '../../lib/supabase'
import { useOwnerId } from '../sharing/DataOwnerContext'
import type { Budget } from './progress'

/** Orçamentos de um mês. */
export function useBudgets(month: string) {
  const ownerId = useOwnerId()
  const m = firstDayOfMonth(month)
  return useQuery({
    queryKey: ['budgets', ownerId, m],
    enabled: !!ownerId,
    queryFn: async () =>
      throwIfError(await supabase.from('budgets').select('*').eq('user_id', ownerId!).eq('month', m)) as Budget[],
  })
}

export function useSaveBudget() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({
      id,
      category_id,
      month,
      amount_cents,
    }: {
      id?: string
      category_id: string
      month: string
      amount_cents: number
    }) => {
      if (id) throwIfError(await supabase.from('budgets').update({ amount_cents }).eq('id', id))
      else throwIfError(await supabase.from('budgets').insert({ category_id, month, amount_cents }))
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['budgets'] }),
  })
}

export function useDeleteBudget() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => throwIfError(await supabase.from('budgets').delete().eq('id', id)),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['budgets'] }),
  })
}

/** Copia os orçamentos de um mês para outro (ignora categorias que já têm orçamento no destino). */
export function useCopyBudgets() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ source, target }: { source: Budget[]; target: string }) => {
      const rows = source.map((b) => ({ category_id: b.category_id, month: target, amount_cents: b.amount_cents }))
      if (rows.length === 0) return 0
      throwIfError(
        await supabase
          .from('budgets')
          .upsert(rows, { onConflict: 'user_id,category_id,month', ignoreDuplicates: true }),
      )
      return rows.length
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['budgets'] }),
  })
}
