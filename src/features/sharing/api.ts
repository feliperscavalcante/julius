import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { throwIfError } from '../../lib/dbErrors'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../auth/AuthContext'

interface ShareRow {
  id: string
  owner_id: string
  viewer_id: string
  created_at: string
}

export interface ShareWithPerson extends ShareRow {
  /** A outra pessoa do compartilhamento */
  person_id: string
  person_name: string
}

/** Compartilhamentos em que participo, separados por direção, com o nome da outra pessoa. */
export function useShares() {
  const { user } = useAuth()
  return useQuery({
    queryKey: ['shares', user?.id],
    enabled: !!user,
    queryFn: async () => {
      const rows = throwIfError(await supabase.from('shares').select('*').order('created_at')) as ShareRow[]
      const otherIds = [...new Set(rows.map((r) => (r.owner_id === user!.id ? r.viewer_id : r.owner_id)))]
      const profiles = otherIds.length
        ? (throwIfError(await supabase.from('profiles').select('id, display_name').in('id', otherIds)) as {
            id: string
            display_name: string
          }[])
        : []
      const nameOf = new Map(profiles.map((p) => [p.id, p.display_name]))
      const withPerson = (r: ShareRow, personId: string): ShareWithPerson => ({
        ...r,
        person_id: personId,
        person_name: nameOf.get(personId) ?? 'Usuário',
      })
      return {
        /** Quem pode ver os meus dados */
        given: rows.filter((r) => r.owner_id === user!.id).map((r) => withPerson(r, r.viewer_id)),
        /** De quem eu posso ver os dados */
        received: rows.filter((r) => r.viewer_id === user!.id).map((r) => withPerson(r, r.owner_id)),
      }
    },
  })
}

export class ShareError extends Error {}

/** Compartilha meus dados (somente leitura) com a conta dona do e-mail. */
export function useShareWithEmail() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (email: string) => {
      const { data, error } = await supabase.rpc('share_with_email', { p_email: email.trim() })
      if (error) {
        if (error.message.includes('você mesmo')) throw new ShareError('Esse é o seu próprio e-mail.')
        throw error
      }
      if (data === false) throw new ShareError('Não encontramos uma conta no Julius com esse e-mail.')
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['shares'] }),
  })
}

/** Revoga (se sou o dono) ou sai do compartilhamento (se sou quem visualiza). */
export function useRemoveShare() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => throwIfError(await supabase.from('shares').delete().eq('id', id)),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['shares'] }),
  })
}
