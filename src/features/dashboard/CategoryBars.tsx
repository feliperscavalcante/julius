import { formatCents } from '../../lib/money'
import type { CategorySlice } from './metrics'

/**
 * Despesas por categoria como lista de barras (mais legível que pizza):
 * nome, valor e participação, com barras alinhadas numa única cor.
 */
export default function CategoryBars({ slices }: { slices: CategorySlice[] }) {
  const total = slices.reduce((s, c) => s + c.amount_cents, 0)
  const max = Math.max(...slices.map((s) => s.amount_cents), 1)

  return (
    <ul className="flex flex-col gap-3">
      {slices.map((s) => {
        const pct = total ? Math.round((s.amount_cents / total) * 100) : 0
        return (
          <li key={s.id ?? 'sem'}>
            <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
              <span className="min-w-0 truncate text-slate-800">
                {s.icon && <span aria-hidden="true">{s.icon} </span>}
                {s.name}
              </span>
              <span className="shrink-0 tabular-nums text-slate-900">
                <strong>{formatCents(s.amount_cents)}</strong>
                <span className="ml-1.5 text-xs text-slate-500">{pct}%</span>
              </span>
            </div>
            <div className="h-2 rounded-full bg-slate-100" aria-hidden="true">
              <div className="h-full rounded-full bg-brand-700" style={{ width: `${(s.amount_cents / max) * 100}%` }} />
            </div>
          </li>
        )
      })}
    </ul>
  )
}
