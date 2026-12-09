import { createContext, useContext } from 'react'

export interface Settings {
  /** Mostra "R$ •••••" no lugar dos valores (útil em público) */
  hideValues: boolean
  setHideValues: (value: boolean) => Promise<void>
}

export const SettingsContext = createContext<Settings | null>(null)

export function useSettings(): Settings {
  const ctx = useContext(SettingsContext)
  if (!ctx) throw new Error('useSettings deve ser usado dentro de <SettingsProvider>')
  return ctx
}
