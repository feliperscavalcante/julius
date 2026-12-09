import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { throwIfError } from '../../lib/dbErrors'
import { supabase } from '../../lib/supabase'
import type { Account, AccountBalance } from '../../types/database'
import { useOwnerId } from '../sharing/DataOwnerContext'

export type AccountInput = Pick<Account, 'name' | 'type' | 'initial_balance_cents' | 'color' | 'include_in_total'> & {
  id?: string
}

/** Contas do próprio usuário (o RLS também devolveria as compartilhadas). */
export function useAccounts() {
  const ownerId = useOwnerId()
  return useQuery({
    queryKey: ['accounts', ownerId],
    enabled: !!ownerId,
    queryFn: async () =>
      throwIfError(
        await supabase
          .from('accounts')
          .select('*')
          .eq('user_id', ownerId!)
          .order('archived')
          .order('sort_order')
          .order('name'),
      ) as Account[],
  })
}

export function useAccountBalances() {
  const ownerId = useOwnerId()
  return useQuery({
    queryKey: ['balances', ownerId],
    enabled: !!ownerId,
    queryFn: async () => {
      const rows = throwIfError(
        await supabase.from('account_balances').select('*').eq('user_id', ownerId!),
      ) as AccountBalance[]
      return new Map(rows.map((r) => [r.account_id, r.balance_cents]))
    },
  })
}

export function useSaveAccount() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, ...fields }: AccountInput) => {
      if (id) throwIfError(await supabase.from('accounts').update(fields).eq('id', id))
      else throwIfError(await supabase.from('accounts').insert(fields))
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['accounts'] })
      void qc.invalidateQueries({ queryKey: ['balances'] })
    },
  })
}

export function useSetAccountArchived() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, archived }: { id: string; archived: boolean }) =>
      throwIfError(await supabase.from('accounts').update({ archived }).eq('id', id)),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['accounts'] }),
  })
}

export function useDeleteAccount() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => throwIfError(await supabase.from('accounts').delete().eq('id', id)),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['accounts'] })
      void qc.invalidateQueries({ queryKey: ['balances'] })
    },
  })
}
