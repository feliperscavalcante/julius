import type { Session } from '@supabase/supabase-js'
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { supabase } from '../../lib/supabase'
import { AuthContext, type AuthState, type Profile } from './AuthContext'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true)
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [recoveringPassword, setRecoveringPassword] = useState(false)

  const userId = session?.user.id ?? null

  const loadProfile = useCallback(async (id: string | null) => {
    if (!id) {
      setProfile(null)
      return
    }
    const { data } = await supabase
      .from('profiles')
      .select('id, display_name')
      .eq('id', id)
      .maybeSingle()
    setProfile(data)
  }, [])

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setLoading(false)
    })

    const { data: listener } = supabase.auth.onAuthStateChange((event, newSession) => {
      setSession(newSession)
      if (event === 'PASSWORD_RECOVERY') setRecoveringPassword(true)
      if (event === 'SIGNED_OUT') setRecoveringPassword(false)
    })

    return () => listener.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    void loadProfile(userId)
  }, [userId, loadProfile])

  const value = useMemo<AuthState>(
    () => ({
      loading,
      session,
      user: session?.user ?? null,
      profile,
      recoveringPassword,
      finishRecovery: () => setRecoveringPassword(false),
      signOut: async () => {
        await supabase.auth.signOut()
      },
      refreshProfile: () => loadProfile(userId),
    }),
    [loading, session, profile, recoveringPassword, loadProfile, userId],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
