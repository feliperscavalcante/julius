/** Traduz as mensagens de erro mais comuns do Supabase Auth. */
export function translateAuthError(message: string): string {
  const m = message.toLowerCase()
  if (m.includes('invalid login credentials')) return 'E-mail ou senha incorretos.'
  if (m.includes('email not confirmed'))
    return 'Confirme seu e-mail pelo link que enviamos antes de entrar.'
  if (m.includes('user already registered')) return 'Já existe uma conta com este e-mail.'
  if (m.includes('signups not allowed') || m.includes('signup is disabled'))
    return 'Novos cadastros estão desativados.'
  if (m.includes('password should be at least'))
    return 'A senha precisa ter pelo menos 8 caracteres.'
  if (m.includes('rate limit') || m.includes('too many requests'))
    return 'Muitas tentativas. Aguarde alguns minutos e tente de novo.'
  if (m.includes('same password')) return 'A nova senha precisa ser diferente da atual.'
  if (m.includes('failed to fetch') || m.includes('network'))
    return 'Sem conexão com o servidor. Verifique sua internet.'
  return 'Algo deu errado. Tente novamente.'
}
