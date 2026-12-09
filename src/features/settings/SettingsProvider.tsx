import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { setMoneyHidden } from '../../lib/money'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../auth/AuthContext'
import { SettingsContext, type Settings } from './SettingsContext'

const LOCAL_KEY = 'julius:ocultar-valores'

function readLocal(): boolean {
  try {
    return localStorage.getItem(LOCAL_KEY) === '1'
  } catch {
    return false
  }
}

function writeLocal(value: boolean) {
  try {
    localStorage.setItem(LOCAL_KEY, value ? '1' : '0')
  } catch {
    // Sem armazenamento local: a preferência continua salva no banco
  }
}

/**
 * Preferências do usuário (tabela user_settings).
 * "Ocultar valores" fica também no aparelho, para valer já na abertura do app,
 * antes de a resposta do banco chegar.
 */
export function SettingsProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const qc = useQueryClient()
  const [hideValues, setHideValuesState] = useState(readLocal)

  const remote = useQuery({
    queryKey: ['settings', user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('user_settings')
        .select('hide_values')
        .eq('user_id', user!.id)
        .maybeSingle()
      if (error) throw error
      return data
    },
  })

  // O valor do banco prevalece quando chega (ex.: alterado em outro aparelho)
  useEffect(() => {
    if (remote.data) {
      setHideValuesState(remote.data.hide_values)
      writeLocal(remote.data.hide_values)
    }
  }, [remote.data])

  // Aplica antes de renderizar os filhos
  setMoneyHidden(hideValues)

  const setHideValues = useCallback(
    async (value: boolean) => {
      setHideValuesState(value)
      writeLocal(value)
      if (!user) return
      await supabase.from('user_settings').update({ hide_values: value }).eq('user_id', user.id)
      void qc.invalidateQueries({ queryKey: ['settings'] })
    },
    [user, qc],
  )

  const value = useMemo<Settings>(() => ({ hideValues, setHideValues }), [hideValues, setHideValues])

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>
}
