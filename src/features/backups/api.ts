import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import { addDays, todayIso } from '../../lib/dates'
import { throwIfError } from '../../lib/dbErrors'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../auth/AuthContext'
import type { BackupData } from './backupFile'

export type SnapshotOrigin = 'manual' | 'auto' | 'pre_restore' | 'import'

export interface SnapshotInfo {
  id: string
  label: string
  origin: SnapshotOrigin
  created_at: string
}

export const ORIGIN_LABELS: Record<SnapshotOrigin, string> = {
  manual: 'Manual',
  auto: 'Automático',
  pre_restore: 'Antes de restaurar',
  import: 'Importado',
}

/** Pontos de restauração do próprio usuário (sem o conteúdo, que é grande). */
export function useSnapshots() {
  const { user } = useAuth()
  return useQuery({
    queryKey: ['snapshots', user?.id],
    enabled: !!user,
    queryFn: async () =>
      throwIfError(
        await supabase
          .from('snapshots')
          .select('id, label, origin, created_at')
          .eq('user_id', user!.id)
          .order('created_at', { ascending: false }),
      ) as SnapshotInfo[],
  })
}

export function useCreateSnapshot() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ label, origin = 'manual' }: { label: string; origin?: 'manual' | 'auto' }) => {
      const { data, error } = await supabase.rpc('create_snapshot', { p_label: label, p_origin: origin })
      if (error) throw error
      return data as string
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['snapshots'] }),
  })
}

/** Restaura e devolve o id do ponto "Antes de restaurar" (para desfazer). */
export function useRestoreSnapshot() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await supabase.rpc('restore_snapshot', { p_id: id })
      if (error) throw error
      return data as string
    },
    // Todos os dados mudaram: recarrega tudo
    onSuccess: () => void qc.invalidateQueries(),
  })
}

export function useDeleteSnapshot() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => throwIfError(await supabase.from('snapshots').delete().eq('id', id)),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['snapshots'] }),
  })
}

export function useImportSnapshot() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ label, data }: { label: string; data: BackupData }) =>
      throwIfError(await supabase.from('snapshots').insert({ label: label.slice(0, 80), origin: 'import', data })),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['snapshots'] }),
  })
}

/** Baixa o ponto de restauração como arquivo .json. */
export async function downloadSnapshot(snapshot: SnapshotInfo) {
  const result = await supabase.from('snapshots').select('data').eq('id', snapshot.id).single()
  if (result.error) throw result.error
  const file = { app: 'julius', label: snapshot.label, ...(result.data.data as BackupData) }
  const blob = new Blob([JSON.stringify(file, null, 1)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `julius-backup-${snapshot.created_at.slice(0, 10)}.json`
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

const WEEK_DAYS = 7

/**
 * Cria um ponto automático por semana, ao abrir o app.
 * Roda uma vez por sessão e só para quem já tem alguma conta cadastrada.
 */
export function useWeeklyAutoSnapshot(enabled: boolean, hasData: boolean) {
  const { user } = useAuth()
  const snapshots = useSnapshots()
  const create = useCreateSnapshot()
  const done = useRef(false)

  useEffect(() => {
    if (!enabled || !hasData || !user || !snapshots.data || done.current) return
    done.current = true
    const lastAuto = snapshots.data.find((s) => s.origin === 'auto')
    const limit = addDays(todayIso(), -WEEK_DAYS)
    if (lastAuto && lastAuto.created_at.slice(0, 10) > limit) return
    create.mutate({ label: 'Cópia automática semanal', origin: 'auto' })
  }, [enabled, hasData, user, snapshots.data, create])
}
