import { X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useBackToClose } from '../../lib/backButton'
import {
  FeedbackContext,
  type ConfirmOptions,
  type ConfirmResult,
  type Feedback,
  type ToastOptions,
} from './FeedbackContext'

interface ToastItem extends ToastOptions {
  id: number
  message: string
}

interface PendingConfirm extends ConfirmOptions {
  resolve: (result: ConfirmResult) => void
}

const TONE_STYLES = {
  success: 'bg-ink text-white',
  info: 'bg-ink text-white',
  error: 'bg-red-700 text-white',
} as const

/** Avisos rápidos (toasts) e diálogos de confirmação do app. */
export function FeedbackProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([])
  const [pending, setPending] = useState<PendingConfirm | null>(null)
  const nextId = useRef(1)

  const dismiss = useCallback((id: number) => setToasts((list) => list.filter((t) => t.id !== id)), [])

  const toast = useCallback(
    (message: string, options: ToastOptions = {}) => {
      const id = nextId.current++
      // Um aviso por vez: o novo substitui o anterior
      setToasts([{ id, message, tone: 'success', ...options }])
      const duration = options.duration ?? (options.action ? 7000 : 4000)
      window.setTimeout(() => dismiss(id), duration)
    },
    [dismiss],
  )

  const confirm = useCallback(
    (options: ConfirmOptions) => new Promise<ConfirmResult>((resolve) => setPending({ ...options, resolve })),
    [],
  )

  const value = useMemo<Feedback>(() => ({ toast, confirm }), [toast, confirm])

  return (
    <FeedbackContext.Provider value={value}>
      {children}

      {/* Avisos: acima da navegação inferior no celular */}
      <div className="pointer-events-none fixed inset-x-0 bottom-24 z-[60] flex flex-col items-center gap-2 px-4 print:hidden">
        {toasts.map((t) => (
          <div
            key={t.id}
            role={t.tone === 'error' ? 'alert' : 'status'}
            className={`pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-xl px-4 py-3 text-sm shadow-lg ${TONE_STYLES[t.tone ?? 'success']}`}
          >
            <span className="flex-1">{t.message}</span>
            {t.action && (
              <button
                className="shrink-0 font-semibold text-brand-100 underline-offset-2 hover:underline"
                onClick={async () => {
                  dismiss(t.id)
                  await t.action!.onClick()
                }}
              >
                {t.action.label}
              </button>
            )}
            <button
              aria-label="Fechar aviso"
              className="shrink-0 opacity-70 hover:opacity-100"
              onClick={() => dismiss(t.id)}
            >
              <X aria-hidden="true" size={20} />
            </button>
          </div>
        ))}
      </div>

      {pending && (
        <ConfirmDialog
          options={pending}
          onResult={(result) => {
            pending.resolve(result)
            setPending(null)
          }}
        />
      )}
    </FeedbackContext.Provider>
  )
}

function ConfirmDialog({ options, onResult }: { options: ConfirmOptions; onResult: (r: ConfirmResult) => void }) {
  const [choice, setChoice] = useState(options.choices?.[0]?.value ?? '')
  const confirmRef = useRef<HTMLButtonElement>(null)
  useBackToClose(true, () => onResult(false))

  useEffect(() => {
    confirmRef.current?.focus()
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onResult(false)
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onResult])

  const danger = options.tone === 'danger'

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center p-4 sm:items-center">
      <button aria-label="Cancelar" className="absolute inset-0 bg-black/55" onClick={() => onResult(false)} />
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        className="relative w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl"
      >
        <h2 id="confirm-title" className="text-lg font-semibold">
          {options.title}
        </h2>
        {options.message && <p className="mt-1 text-sm text-slate-600">{options.message}</p>}

        {options.choices && (
          <div className="mt-4 flex flex-col gap-2" role="radiogroup">
            {options.choices.map((c) => (
              <label
                key={c.value}
                className={`flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 ring-1 ${
                  choice === c.value ? 'bg-brand-50 ring-brand-500' : 'ring-slate-200'
                }`}
              >
                <input
                  type="radio"
                  name="confirm-choice"
                  className="accent-brand-700"
                  checked={choice === c.value}
                  onChange={() => setChoice(c.value)}
                />
                <span className="text-sm font-medium">{c.label}</span>
              </label>
            ))}
          </div>
        )}

        <div className="mt-5 flex gap-2">
          <button
            className="h-11 flex-1 rounded-xl bg-white text-sm font-semibold text-slate-800 ring-1 ring-slate-300 hover:bg-slate-50"
            onClick={() => onResult(false)}
          >
            {options.cancelLabel ?? 'Cancelar'}
          </button>
          <button
            ref={confirmRef}
            className={`h-11 flex-1 rounded-xl text-sm font-semibold text-white ${
              danger ? 'bg-red-600 hover:brightness-110' : 'bg-brand-700 hover:brightness-110'
            }`}
            onClick={() => onResult(options.choices ? choice : true)}
          >
            {options.confirmLabel ?? 'Confirmar'}
          </button>
        </div>
      </div>
    </div>
  )
}
