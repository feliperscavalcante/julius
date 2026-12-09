import { useState } from 'react'
import { formatMonth } from '../../lib/dates'
import { formatCents } from '../../lib/money'
import type { MonthTotals } from './metrics'

// Cores categóricas validadas (slots 1 e 2 da paleta de referência, checagem de daltonismo OK).
// O laranja fica abaixo de 3:1 no fundo branco: por isso há legenda, valores no toque e tabela.
const INCOME = '#257de0'
const EXPENSE = '#f47230'
const PLOT_HEIGHT = 160

const compact = new Intl.NumberFormat('pt-BR', { notation: 'compact', maximumFractionDigits: 1 })
const shortMonth = new Intl.DateTimeFormat('pt-BR', { month: 'short' })
function monthAbbr(iso: string) {
  const [y, m] = iso.split('-').map(Number)
  return shortMonth.format(new Date(y, m - 1, 1)).replace('.', '')
}

/** Valor "redondo" logo acima do máximo, para a escala do eixo. */
function niceMax(value: number): number {
  if (value <= 0) return 100
  const magnitude = 10 ** Math.floor(Math.log10(value))
  for (const step of [1, 2, 2.5, 5, 10]) {
    if (step * magnitude >= value) return step * magnitude
  }
  return 10 * magnitude
}

export default function IncomeExpenseChart({ data }: { data: MonthTotals[] }) {
  const [active, setActive] = useState<number | null>(null)
  const [showTable, setShowTable] = useState(false)
  const max = niceMax(Math.max(...data.flatMap((d) => [d.income_cents, d.expense_cents])))
  const ticks = [max, max / 2, 0]
  const current = active !== null ? data[active] : null

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-4 text-xs text-slate-600" aria-hidden="true">
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm" style={{ background: INCOME }} /> Receitas
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm" style={{ background: EXPENSE }} /> Despesas
        </span>
      </div>

      {/* Detalhe do mês tocado/selecionado (substitui o tooltip, funciona no toque) */}
      <div className="mb-2 min-h-10 rounded-lg bg-slate-50 px-3 py-1.5 text-xs text-slate-700" aria-live="polite">
        {current ? (
          <>
            <strong className="text-slate-900">{formatMonth(current.month)}</strong> · Receitas{' '}
            {formatCents(current.income_cents)} · Despesas {formatCents(current.expense_cents)} · Resultado{' '}
            <strong>{formatCents(current.income_cents - current.expense_cents)}</strong>
          </>
        ) : (
          <span className="text-slate-500">Toque ou passe o mouse sobre um mês para ver os valores.</span>
        )}
      </div>

      <div className="flex gap-2" aria-hidden="true">
        {/* Eixo Y */}
        <div
          className="flex flex-col justify-between text-right text-[10px] text-slate-400"
          style={{ height: PLOT_HEIGHT }}
        >
          {ticks.map((t) => (
            <span key={t} className="leading-none">
              {compact.format(t / 100)}
            </span>
          ))}
        </div>

        <div className="relative flex-1">
          {/* Grade recessiva */}
          <div className="absolute inset-x-0 top-0 flex flex-col justify-between" style={{ height: PLOT_HEIGHT }}>
            {ticks.map((t) => (
              <div key={t} className={`border-t ${t === 0 ? 'border-slate-300' : 'border-dashed border-slate-100'}`} />
            ))}
          </div>

          <div
            className="relative grid gap-1"
            style={{ gridTemplateColumns: `repeat(${data.length}, minmax(0, 1fr))` }}
          >
            {data.map((d, i) => (
              <button
                key={d.month}
                type="button"
                className={`group flex flex-col items-center rounded-md outline-none focus-visible:ring-2 focus-visible:ring-brand-500 ${
                  active === i ? 'bg-slate-100/70' : ''
                }`}
                onMouseEnter={() => setActive(i)}
                onMouseLeave={() => setActive(null)}
                onFocus={() => setActive(i)}
                onBlur={() => setActive(null)}
                onClick={() => setActive(active === i ? null : i)}
              >
                <div className="flex w-full items-end justify-center gap-[2px]" style={{ height: PLOT_HEIGHT }}>
                  <div
                    className="w-[38%] max-w-5 rounded-t"
                    style={{
                      height: `${(d.income_cents / max) * 100}%`,
                      background: INCOME,
                      minHeight: d.income_cents ? 2 : 0,
                    }}
                  />
                  <div
                    className="w-[38%] max-w-5 rounded-t"
                    style={{
                      height: `${(d.expense_cents / max) * 100}%`,
                      background: EXPENSE,
                      minHeight: d.expense_cents ? 2 : 0,
                    }}
                  />
                </div>
                <span className="mt-1 text-[11px] capitalize text-slate-500">{monthAbbr(d.month)}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      <button className="mt-3 text-xs font-semibold text-brand-700" onClick={() => setShowTable((v) => !v)}>
        {showTable ? 'Ocultar tabela' : 'Ver em tabela'}
      </button>

      {/* Tabela: sempre disponível para leitores de tela; visível quando pedida */}
      <div className={showTable ? 'mt-2 overflow-x-auto' : 'sr-only'}>
        <table className="w-full text-sm">
          <caption className="sr-only">Receitas e despesas por mês</caption>
          <thead>
            <tr className="text-left text-xs text-slate-500">
              <th className="py-1 font-medium">Mês</th>
              <th className="py-1 text-right font-medium">Receitas</th>
              <th className="py-1 text-right font-medium">Despesas</th>
              <th className="py-1 text-right font-medium">Resultado</th>
            </tr>
          </thead>
          <tbody className="tabular-nums">
            {data.map((d) => (
              <tr key={d.month} className="border-t border-slate-100">
                <td className="py-1.5">{formatMonth(d.month)}</td>
                <td className="py-1.5 text-right">{formatCents(d.income_cents)}</td>
                <td className="py-1.5 text-right">{formatCents(d.expense_cents)}</td>
                <td
                  className={`py-1.5 text-right font-semibold ${d.income_cents - d.expense_cents < 0 ? 'text-red-600' : ''}`}
                >
                  {formatCents(d.income_cents - d.expense_cents)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
