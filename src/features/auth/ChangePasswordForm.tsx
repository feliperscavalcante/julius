import { useState, type FormEvent } from 'react'
import { useFeedback } from '../../components/feedback/FeedbackContext'
import { Alert, Button, Modal, TextField } from '../../components/ui'
import { supabase } from '../../lib/supabase'
import { translateAuthError } from './authErrors'

const MIN_PASSWORD = 8

/** Troca a senha de quem já está logado (não depende de e-mail). */
export default function ChangePasswordForm({ onClose }: { onClose: () => void }) {
  const { toast } = useFeedback()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (password.length < MIN_PASSWORD) return setError(`A senha precisa ter pelo menos ${MIN_PASSWORD} caracteres.`)
    if (password !== confirm) return setError('As senhas não são iguais.')
    setBusy(true)
    const { error } = await supabase.auth.updateUser({ password })
    setBusy(false)
    if (error) return setError(translateAuthError(error.message))
    onClose()
    toast('Senha alterada')
  }

  return (
    <Modal
      open
      title="Alterar senha"
      onClose={onClose}
      footer={
        <Button type="submit" form="password-form" className="w-full" disabled={busy}>
          {busy ? 'Salvando...' : 'Salvar nova senha'}
        </Button>
      }
    >
      <form id="password-form" onSubmit={handleSubmit} className="flex flex-col gap-4">
        <TextField
          id="change-password"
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
          id="change-password-confirm"
          label="Repita a nova senha"
          type="password"
          autoComplete="new-password"
          required
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
        />
        {error && <Alert tone="error">{error}</Alert>}
      </form>
    </Modal>
  )
}
