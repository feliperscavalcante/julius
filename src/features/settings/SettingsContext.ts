import { createContext, useContext } from 'react'

import type { DashboardLayout } from '../dashboard/layout'
import type { ThemePreference } from './theme'

export interface Settings {
  /** Mostra "R$ •••••" no lugar dos valores (útil em público) */
  hideValues: boolean
  setHideValues: (value: boolean) => Promise<void>
  theme: ThemePreference
  setTheme: (value: ThemePreference) => Promise<void>
  /** Cor de destaque em hexadecimal (tom 700) */
  accent: string
  setAccent: (hex: string) => Promise<void>
  /** Ordem e blocos ocultos do resumo (null: padrão) */
  dashboard: Partial<DashboardLayout> | null
  setDashboard: (layout: DashboardLayout) => Promise<void>
}

export const SettingsContext = createContext<Settings | null>(null)

export function useSettings(): Settings {
  const ctx = useContext(SettingsContext)
  if (!ctx) throw new Error('useSettings deve ser usado dentro de <SettingsProvider>')
  return ctx
}
