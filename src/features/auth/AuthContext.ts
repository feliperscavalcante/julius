import type { Session, User } from '@supabase/supabase-js'
import { createContext, useContext } from 'react'

export interface Profile {
  id: string
  display_name: string
}

export interface AuthState {
  /** true enquanto a sessão salva ainda está sendo lida */
  loading: boolean
  session: Session | null
  user: User | null
  profile: Profile | null
  /** true quando o usuário chegou pelo link de "esqueci a senha" */
  recoveringPassword: boolean
  finishRecovery: () => void
  signOut: () => Promise<void>
  refreshProfile: () => Promise<void>
}

export const AuthContext = createContext<AuthState | null>(null)

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth deve ser usado dentro de <AuthProvider>')
  return ctx
}
