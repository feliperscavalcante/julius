import { Link } from 'react-router-dom'
import { Card } from '../components/ui'
import { useAccountBalances, useAccounts } from '../features/accounts/api'
import { useAuth } from '../features/auth/AuthContext'
import { useMonthTransactions } from '../features/transactions/api'
import { firstDayOfMonth, formatMonth, todayIso } from '../lib/dates'
import { formatCents } from '../lib/money'

export default function HomePage() {
  const { profile } = useAuth()
  const month = firstDayOfMonth(todayIso())
  const accounts = useAccounts()
  const balances = useAccountBalances()
  const transactions = useMonthTransactions(month)

  const total = (accounts.data ?? [])
    .filter((a) => !a.archived && a.include_in_total)
    .reduce((sum, a) => sum + (balances.data?.get(a.id) ?? 0), 0)

  const rows = transactions.data ?? []
  const income = rows.filter((t) => t.kind === 'income').reduce((s, t) => s + t.amount_cents, 0)
  const expense = rows.filter((t) => t.kind === 'expense').reduce((s, t) => s + t.amount_cents, 0)
  const pending = rows.filter((t) => t.kind === 'expense' && !t.paid).reduce((s, t) => s + t.amount_cents, 0)

  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold">Olá{profile ? `, ${profile.display_name}` : ''}!</h1>

      <Card className="p-5">
        <p className="text-sm text-slate-600">Saldo nas contas</p>
        <p className={`text-3xl font-bold tabular-nums ${total < 0 ? 'text-red-600' : ''}`}>{formatCents(total)}</p>
        <Link to="/contas" className="mt-2 inline-block text-sm font-semibold text-brand-700">
          Ver contas →
        </Link>
      </Card>

      <Card className="p-5">
        <p className="mb-3 text-sm text-slate-600">{formatMonth(month)}</p>
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat label="Receitas" value={income} tone="text-emerald-600" />
          <Stat label="Despesas" value={expense} tone="text-red-600" />
          <Stat label="Resultado" value={income - expense} tone={income - expense < 0 ? 'text-red-600' : ''} />
          <Stat label="A pagar" value={pending} tone="text-amber-600" />
        </dl>
        <Link to="/lancamentos" className="mt-3 inline-block text-sm font-semibold text-brand-700">
          Ver lançamentos →
        </Link>
      </Card>

      <p className="text-center text-xs text-slate-400">
        Dashboard com gráficos e cartões de crédito chegam nas próximas versões.
      </p>
    </section>
  )
}

function Stat({ label, value, tone }: { label: string; value: number; tone: string }) {
  return (
    <div>
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className={`font-bold tabular-nums ${tone}`}>{formatCents(value)}</dd>
    </div>
  )
}
