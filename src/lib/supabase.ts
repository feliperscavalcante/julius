import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

if (!url || !key) {
  throw new Error(
    'Variáveis VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY não configuradas. Veja o .env.example.',
  )
}

// A chave publishable é pública por definição. A proteção dos dados
// vem das políticas RLS do banco (supabase/migrations).
export const supabase = createClient(url, key, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    // PKCE devolve "?code=" na URL, o que convive bem com o HashRouter (#/rota).
    flowType: 'pkce',
  },
})

/** URL pública do app, usada nos links enviados por e-mail. */
export const appUrl = new URL(import.meta.env.BASE_URL, window.location.origin).toString()
