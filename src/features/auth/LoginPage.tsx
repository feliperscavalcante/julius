import { useState, type FormEvent } from 'react'
import { Alert, AuthCard, Button, TextField } from '../../components/ui'
import { appUrl, supabase } from '../../lib/supabase'
import { translateAuthError } from './authErrors'

type Mode = 'signIn' | 'signUp' | 'forgot'

const MIN_PASSWORD = 8

const titles: Record<Mode, { title: string; subtitle: string; action: string }> = {
  signIn: { title: 'Entrar no Julius', subtitle: 'Suas finanças, no celular e no computador.', action: 'Entrar' },
  signUp: { title: 'Criar conta', subtitle: 'Leva menos de um minuto.', action: 'Criar conta' },
  forgot: {
    title: 'Recuperar senha',
    subtitle: 'Enviaremos um link para você criar uma nova senha.',
    action: 'Enviar link',
  },
}

export default function LoginPage() {
  const [mode, setMode] = useState<Mode>('signIn')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)

  function switchMode(next: Mode) {
    setMode(next)
    setError(null)
    setSuccess(null)
    setPassword('')
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setSuccess(null)

    if (mode === 'signUp' && password.length < MIN_PASSWORD) {
      setError(`A senha precisa ter pelo menos ${MIN_PASSWORD} caracteres.`)
      return
    }

    setBusy(true)
    try {
      if (mode === 'signIn') {
        const { error } = await supabase.auth.signInWithPassword({ email, password })
        if (error) setError(translateAuthError(error.message))
      } else if (mode === 'signUp') {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { data: { display_name: name.trim() }, emailRedirectTo: appUrl },
        })
        if (error) setError(translateAuthError(error.message))
        else if (!data.session)
          setSuccess('Conta criada! Abra o e-mail que enviamos e clique no link de confirmação.')
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: appUrl })
        if (error) setError(translateAuthError(error.message))
        // Mesma mensagem exista ou não a conta, para não revelar quais e-mails estão cadastrados.
        else setSuccess('Se houver uma conta com este e-mail, você receberá o link em instantes.')
      }
    } finally {
      setBusy(false)
    }
  }

  const t = titles[mode]

  return (
    <AuthCard title={t.title} subtitle={t.subtitle}>
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        {mode === 'signUp' && (
          <TextField
            id="name"
            label="Como quer ser chamado"
            autoComplete="given-name"
            required
            maxLength={80}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        )}
        <TextField
          id="email"
          label="E-mail"
          type="email"
          autoComplete="email"
          inputMode="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        {mode !== 'forgot' && (
          <TextField
            id="password"
            label="Senha"
            type="password"
            autoComplete={mode === 'signIn' ? 'current-password' : 'new-password'}
            required
            minLength={mode === 'signUp' ? MIN_PASSWORD : undefined}
            hint={mode === 'signUp' ? `Mínimo de ${MIN_PASSWORD} caracteres.` : undefined}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        )}

        {error && <Alert tone="error">{error}</Alert>}
        {success && <Alert tone="success">{success}</Alert>}

        <Button type="submit" disabled={busy}>
          {busy ? 'Aguarde...' : t.action}
        </Button>
      </form>

      <div className="mt-4 flex flex-col items-center gap-1 text-sm">
        {mode === 'signIn' && (
          <>
            <Button variant="ghost" type="button" onClick={() => switchMode('forgot')}>
              Esqueci minha senha
            </Button>
            <Button variant="ghost" type="button" onClick={() => switchMode('signUp')}>
              Criar uma conta
            </Button>
          </>
        )}
        {mode !== 'signIn' && (
          <Button variant="ghost" type="button" onClick={() => switchMode('signIn')}>
            Voltar para o login
          </Button>
        )}
      </div>
    </AuthCard>
  )
}
