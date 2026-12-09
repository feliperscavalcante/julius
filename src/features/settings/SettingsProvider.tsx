import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { setMoneyHidden } from '../../lib/money'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../auth/AuthContext'
import type { DashboardLayout } from '../dashboard/layout'
import { SettingsContext, type Settings } from './SettingsContext'
import { applyTheme, cacheAppearance, DEFAULT_ACCENT, readCachedAppearance, type ThemePreference } from './theme'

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
  const [appearance, setAppearance] = useState(readCachedAppearance)

  const remote = useQuery({
    queryKey: ['settings', user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('user_settings')
        .select('hide_values, theme, accent_color, preferences')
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
      setAppearance({
        theme: (remote.data.theme as ThemePreference) ?? 'system',
        accent: remote.data.accent_color ?? DEFAULT_ACCENT.hex,
      })
    }
  }, [remote.data])

  // Aplica tema e cor; no modo "sistema", acompanha a troca de tema do aparelho
  useEffect(() => {
    applyTheme(appearance.theme, appearance.accent)
    cacheAppearance(appearance.theme, appearance.accent)
    if (appearance.theme !== 'system') return
    const media = window.matchMedia?.('(prefers-color-scheme: dark)')
    const onChange = () => applyTheme('system', appearance.accent)
    media?.addEventListener('change', onChange)
    return () => media?.removeEventListener('change', onChange)
  }, [appearance])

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

  const saveAppearance = useCallback(
    async (next: { theme: ThemePreference; accent: string }) => {
      setAppearance(next)
      if (!user) return
      await supabase
        .from('user_settings')
        .update({ theme: next.theme, accent_color: next.accent })
        .eq('user_id', user.id)
      void qc.invalidateQueries({ queryKey: ['settings'] })
    },
    [user, qc],
  )

  const preferences = (remote.data?.preferences ?? {}) as Record<string, unknown>
  const dashboard = (preferences.dashboard ?? null) as Partial<DashboardLayout> | null

  const setDashboard = useCallback(
    async (layout: DashboardLayout) => {
      if (!user) return
      const next = { ...preferences, dashboard: layout }
      qc.setQueryData(['settings', user.id], { ...remote.data, preferences: next })
      const { error } = await supabase.from('user_settings').update({ preferences: next }).eq('user_id', user.id)
      if (error) {
        void qc.invalidateQueries({ queryKey: ['settings'] })
        throw error
      }
    },
    [user, qc, preferences, remote.data],
  )

  const value = useMemo<Settings>(
    () => ({
      hideValues,
      setHideValues,
      theme: appearance.theme,
      accent: appearance.accent,
      setTheme: (theme) => saveAppearance({ ...appearance, theme }),
      setAccent: (accent) => saveAppearance({ ...appearance, accent }),
      dashboard,
      setDashboard,
    }),
    [hideValues, setHideValues, appearance, saveAppearance, dashboard, setDashboard],
  )

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>
}
