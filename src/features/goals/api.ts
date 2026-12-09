import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { throwIfError } from '../../lib/dbErrors'
import { supabase } from '../../lib/supabase'
import type { Goal } from '../../types/database'
import { useOwnerId } from '../sharing/DataOwnerContext'

export type GoalInput = Pick<Goal, 'name' | 'target_cents' | 'target_date' | 'account_id' | 'color' | 'icon'> & {
  id?: string
}

export function useGoals() {
  const ownerId = useOwnerId()
  return useQuery({
    queryKey: ['goals', ownerId],
    enabled: !!ownerId,
    queryFn: async () =>
      throwIfError(
        await supabase
          .from('goals')
          .select('*')
          .eq('user_id', ownerId!)
          .order('target_date', { ascending: true, nullsFirst: false })
          .order('name'),
      ) as Goal[],
  })
}

export function useSaveGoal() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, ...fields }: GoalInput) => {
      if (id) throwIfError(await supabase.from('goals').update(fields).eq('id', id))
      else throwIfError(await supabase.from('goals').insert(fields))
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['goals'] }),
  })
}

export function useDeleteGoal() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => throwIfError(await supabase.from('goals').delete().eq('id', id)),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['goals'] }),
  })
}
