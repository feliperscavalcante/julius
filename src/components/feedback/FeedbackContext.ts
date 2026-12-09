import { createContext, useContext } from 'react'

export interface ToastOptions {
  tone?: 'success' | 'error' | 'info'
  /** Botão de ação dentro do aviso (ex.: "Desfazer") */
  action?: { label: string; onClick: () => void | Promise<void> }
  /** Tempo na tela, em ms (padrão: 4s, ou 7s quando há ação) */
  duration?: number
}

export interface ConfirmOptions {
  title: string
  message?: string
  confirmLabel?: string
  cancelLabel?: string
  /** "danger" pinta o botão de confirmar de vermelho */
  tone?: 'danger' | 'default'
  /** Opções extras (ex.: "Só este" / "Este e os próximos"); a escolhida volta no resultado */
  choices?: { value: string; label: string }[]
}

/** false = cancelou; true = confirmou; string = confirmou escolhendo essa opção */
export type ConfirmResult = boolean | string

export interface Feedback {
  toast: (message: string, options?: ToastOptions) => void
  confirm: (options: ConfirmOptions) => Promise<ConfirmResult>
}

export const FeedbackContext = createContext<Feedback | null>(null)

export function useFeedback(): Feedback {
  const ctx = useContext(FeedbackContext)
  if (!ctx) throw new Error('useFeedback deve ser usado dentro de <FeedbackProvider>')
  return ctx
}
