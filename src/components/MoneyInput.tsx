import { useRef, useState, type ClipboardEvent } from 'react'
import { centsToInput, digitsToCents, parseToCents } from '../lib/money'

interface Props {
  id: string
  label: string
  /** Valor em centavos; null quando o campo está vazio */
  value: number | null
  onChange: (cents: number | null) => void
  hint?: string
  required?: boolean
  autoFocus?: boolean
  /** Mostra o botão +/− (ex.: saldo inicial negativo) */
  allowNegative?: boolean
  /** "bare": sem rótulo visível nem caixa, valor grande (formulário em linhas) */
  variant?: 'boxed' | 'bare'
}

/**
 * Campo de valor em reais com máscara "estilo app de banco":
 * os dígitos entram pela direita e a formatação (1.234,56) é automática.
 * Abre o teclado numérico no celular.
 */
export default function MoneyInput({
  id,
  label,
  value,
  onChange,
  hint,
  required,
  autoFocus,
  allowNegative,
  variant = 'boxed',
}: Props) {
  const inputRef = useRef<HTMLInputElement>(null)
  // O sinal fica guardado aqui para valer mesmo antes de digitar o valor
  const [negative, setNegative] = useState((value ?? 0) < 0)
  const display = value === null || value === 0 ? '' : centsToInput(Math.abs(value))

  function applySign(abs: number | null): number | null {
    if (abs === null) return null
    return negative ? -abs : abs
  }

  function handleChange(text: string) {
    onChange(applySign(digitsToCents(text)))
  }

  // Colar "1.234,56" ou "1234.5" deve manter o valor como escrito, não como dígitos soltos
  function handlePaste(e: ClipboardEvent<HTMLInputElement>) {
    const parsed = parseToCents(e.clipboardData.getData('text'))
    if (parsed === null) return
    e.preventDefault()
    if (allowNegative) setNegative(parsed < 0)
    onChange(allowNegative ? parsed : Math.abs(parsed))
  }

  function toggleSign() {
    const next = !negative
    setNegative(next)
    if (value) onChange(next ? -Math.abs(value) : Math.abs(value))
  }

  // O cursor fica sempre no fim: é ali que os dígitos entram
  function moveCaretToEnd() {
    const el = inputRef.current
    if (!el) return
    requestAnimationFrame(() => el.setSelectionRange(el.value.length, el.value.length))
  }

  if (variant === 'bare') {
    return (
      <div className="flex min-w-0 flex-1 flex-col">
        <label htmlFor={id} className="sr-only">
          {label}
        </label>
        <div className="flex items-baseline gap-1.5">
          <span className="text-lg text-slate-500" aria-hidden="true">
            R$
          </span>
          <input
            ref={inputRef}
            id={id}
            type="text"
            inputMode="numeric"
            autoComplete="off"
            placeholder="0,00"
            required={required}
            autoFocus={autoFocus}
            value={display}
            onChange={(e) => handleChange(e.target.value)}
            onPaste={handlePaste}
            onFocus={moveCaretToEnd}
            onClick={moveCaretToEnd}
            className="w-full min-w-0 bg-transparent text-2xl font-semibold tabular-nums text-slate-900 outline-none placeholder:text-slate-400"
          />
        </div>
        {hint && <p className="text-xs text-slate-500">{hint}</p>}
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium text-slate-700">
        {label}
      </label>
      <div className="flex h-12 items-center rounded-xl border border-slate-300 bg-white transition focus-within:border-brand-600 focus-within:ring-2 focus-within:ring-brand-100">
        {allowNegative && (
          <button
            type="button"
            onClick={toggleSign}
            aria-label={negative ? 'Tornar positivo' : 'Tornar negativo'}
            className={`ml-1.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-base font-bold ${
              negative ? 'bg-red-50 text-red-600' : 'bg-slate-100 text-slate-500'
            }`}
          >
            {negative ? '−' : '+'}
          </button>
        )}
        <span className={`pl-3 text-base ${negative ? 'text-red-600' : 'text-slate-500'}`} aria-hidden="true">
          R$
        </span>
        <input
          ref={inputRef}
          id={id}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          placeholder="0,00"
          required={required}
          autoFocus={autoFocus}
          value={display}
          onChange={(e) => handleChange(e.target.value)}
          onPaste={handlePaste}
          onFocus={moveCaretToEnd}
          onClick={moveCaretToEnd}
          className={`h-full w-full min-w-0 rounded-xl bg-transparent px-2 text-right text-lg font-semibold tabular-nums outline-none ${
            negative ? 'text-red-600' : 'text-slate-900'
          }`}
        />
      </div>
      {hint && <p className="text-xs text-slate-500">{hint}</p>}
    </div>
  )
}
