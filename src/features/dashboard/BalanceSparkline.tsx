import { formatShortDate } from '../../lib/dates'
import { formatCents } from '../../lib/money'

interface Point {
  date: string
  cents: number
  projected: boolean
}

const W = 300
const H = 64
const PAD = 4

/**
 * Saldo dia a dia no mês: linha cheia até hoje (realizado) e tracejada
 * depois (previsto). Uma única série, então dispensa legenda.
 */
export default function BalanceSparkline({ daily }: { daily: Point[] }) {
  if (daily.length < 2) return null
  const values = daily.map((d) => d.cents)
  const min = Math.min(...values, 0)
  const max = Math.max(...values, 0)
  const span = max - min || 1
  const x = (i: number) => PAD + (i / (daily.length - 1)) * (W - PAD * 2)
  const y = (v: number) => PAD + (1 - (v - min) / span) * (H - PAD * 2)

  const lastRealized = daily.findLastIndex((d) => !d.projected)
  const path = (from: number, to: number) =>
    daily
      .slice(from, to + 1)
      .map((d, i) => `${i === 0 ? 'M' : 'L'}${x(from + i).toFixed(1)},${y(d.cents).toFixed(1)}`)
      .join(' ')

  const first = daily[0]
  const last = daily[daily.length - 1]
  const lowest = daily.reduce((a, b) => (b.cents < a.cents ? b : a))

  return (
    <figure className="mt-3">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-16 w-full"
        preserveAspectRatio="none"
        role="img"
        aria-label={`Saldo dia a dia: de ${formatCents(first.cents)} em ${formatShortDate(first.date)} a ${formatCents(
          last.cents,
        )} em ${formatShortDate(last.date)}; menor saldo ${formatCents(lowest.cents)} em ${formatShortDate(lowest.date)}.`}
      >
        {min < 0 && (
          <line
            x1={0}
            x2={W}
            y1={y(0)}
            y2={y(0)}
            className="stroke-red-200"
            strokeWidth={1}
            vectorEffect="non-scaling-stroke"
          />
        )}
        {lastRealized >= 0 && (
          <path
            d={path(0, lastRealized)}
            fill="none"
            className="stroke-brand-600"
            strokeWidth={2}
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        )}
        {lastRealized < daily.length - 1 && (
          <path
            d={path(Math.max(lastRealized, 0), daily.length - 1)}
            fill="none"
            className="stroke-brand-600"
            strokeWidth={2}
            strokeDasharray="4 4"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
            opacity={0.7}
          />
        )}
      </svg>
      <figcaption className="mt-1 flex justify-between text-[11px] text-slate-500">
        <span>{formatShortDate(first.date).slice(0, 5)}</span>
        {lastRealized >= 0 && lastRealized < daily.length - 1 && <span>— realizado · - - previsto</span>}
        <span>{formatShortDate(last.date).slice(0, 5)}</span>
      </figcaption>
    </figure>
  )
}
