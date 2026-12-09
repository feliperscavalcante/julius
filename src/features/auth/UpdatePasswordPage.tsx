import { useState, type FormEvent } from 'react'
import { Alert, AuthCard, Button, TextField } from '../../components/ui'
import { supabase } from '../../lib/supabase'
import { useAuth } from './AuthContext'
import { translateAuthError } from './authErrors'

const MIN_PASSWORD = 8

export default function UpdatePasswordPage() {
  const { finishRecovery } = useAuth()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (password.length < MIN_PASSWORD) {
      setError(`A senha precisa ter pelo menos ${MIN_PASSWORD} caracteres.`)
      return
    }
    if (password !== confirm) {
      setError('As senhas não são iguais.')
      return
    }
    setBusy(true)
    const { error } = await supabase.auth.updateUser({ password })
    setBusy(false)
    if (error) setError(translateAuthError(error.message))
    else finishRecovery()
  }

  return (
    <AuthCard title="Nova senha" subtitle="Escolha uma senha nova para sua conta.">
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <TextField
          id="new-password"
          label="Nova senha"
          type="password"
          autoComplete="new-password"
          required
          minLength={MIN_PASSWORD}
          hint={`Mínimo de ${MIN_PASSWORD} caracteres.`}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <TextField
          id="confirm-password"
          label="Repita a nova senha"
          type="password"
          autoComplete="new-password"
          required
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
        />
        {error && <Alert tone="error">{error}</Alert>}
        <Button type="submit" disabled={busy}>
          {busy ? 'Salvando...' : 'Salvar nova senha'}
        </Button>
      </form>
    </AuthCard>
  )
}
