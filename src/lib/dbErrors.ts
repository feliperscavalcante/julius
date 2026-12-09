import type { PostgrestError } from '@supabase/supabase-js'

/** Mensagens em português para os erros de banco mais comuns. */
export function dbErrorMessage(error: unknown): string {
  const e = error as Partial<PostgrestError> & { message?: string }
  const msg = (e?.message ?? '').toLowerCase()

  if (e?.code === '23503')
    return 'Este item está sendo usado por lançamentos. Arquive em vez de excluir.'
  if (e?.code === '23514') return 'Algum campo está fora do formato esperado. Revise e tente de novo.'
  if (msg.includes('permission denied for'))
    return 'O banco ainda não liberou o acesso a esta parte do app. Rode a migração mais recente no SQL Editor do Supabase.'
  if (e?.code === '42501' || msg.includes('row-level security'))
    return 'Você não tem permissão para alterar este item.'
  if (msg.includes('failed to fetch') || msg.includes('network'))
    return 'Sem conexão com o servidor. Verifique sua internet.'
  if (e?.message && !e.code) return e.message
  return 'Não foi possível salvar. Tente novamente.'
}

/** Lança o erro do Supabase, para o React Query tratar. */
export function throwIfError<T>(result: { data: T; error: PostgrestError | null }): T {
  if (result.error) throw result.error
  return result.data
}
