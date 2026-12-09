import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Alert, Button, Card, EmptyState, ListSkeleton, PageHeader } from '../../components/ui'
import { addMonths, firstDayOfMonth, formatDayHeading, formatMonth, todayIso } from '../../lib/dates'
import { dbErrorMessage } from '../../lib/dbErrors'
import { formatCents } from '../../lib/money'
import type { Transaction } from '../../types/database'
import { useAccounts } from '../accounts/api'
import { useCategories } from '../categories/api'
import { useCards } from '../cards/api'
import { useMonthTransactions, useSetPaid } from './api'
import TransactionEditor from './TransactionEditor'
import TransactionRow from './TransactionRow'

export default function TransactionsPage() {
  const [month, setMonth] = useState(() => firstDayOfMonth(todayIso()))
  const [editing, setEditing] = useState<Transaction | 'new' | null>(null)

  const transactions = useMonthTransactions(month)
  const accounts = useAccounts()
  const cards = useCards()
  const categories = useCategories()
  const setPaid = useSetPaid()

  const accountName = useMemo(() => new Map((accounts.data ?? []).map((a) => [a.id, a.name])), [accounts.data])
  const cardById = useMemo(() => new Map((cards.data ?? []).map((c) => [c.id, c])), [cards.data])

  function whereLabel(t: Transaction): string {
    const acc = (id: string | null) => accountName.get(id ?? '') ?? '?'
    if (t.kind === 'transfer') return `${acc(t.account_id)} → ${acc(t.transfer_account_id)}`
    if (t.kind === 'card_payment')
      return `${acc(t.account_id)} → 💳 ${cardById.get(t.credit_card_id ?? '')?.name ?? '?'}`
    if (t.credit_card_id) {
      const name = cardById.get(t.credit_card_id)?.name ?? '?'
      return `💳 ${name}${t.invoice_month ? ` · fatura ${formatMonth(t.invoice_month).toLowerCase()}` : ''}`
    }
    return acc(t.account_id)
  }
  const categoryById = useMemo(() => new Map((categories.data ?? []).map((c) => [c.id, c])), [categories.data])

  const rows = transactions.data ?? []
  const income = rows.filter((t) => t.kind === 'income').reduce((s, t) => s + t.amount_cents, 0)
  const expense = rows.filter((t) => t.kind === 'expense').reduce((s, t) => s + t.amount_cents, 0)

  const byDay = useMemo(() => {
    const groups = new Map<string, Transaction[]>()
    for (const t of rows) groups.set(t.date, [...(groups.get(t.date) ?? []), t])
    return [...groups.entries()].sort(([a], [b]) => b.localeCompare(a))
  }, [rows])

  const hasAccounts = (accounts.data ?? []).some((a) => !a.archived)

  return (
    <section>
      <PageHeader
        title="Lançamentos"
        action={
          hasAccounts && (
            <span className="hidden sm:block">
              <Button onClick={() => setEditing('new')}>+ Novo lançamento</Button>
            </span>
          )
        }
      />

      <div className="mb-4 flex items-center justify-between rounded-2xl bg-white p-2 shadow-sm ring-1 ring-slate-200">
        <Button variant="ghost" aria-label="Mês anterior" onClick={() => setMonth((m) => addMonths(m, -1))}>
          ‹
        </Button>
        <button
          className="font-semibold"
          onClick={() => setMonth(firstDayOfMonth(todayIso()))}
          title="Voltar para o mês atual"
        >
          {formatMonth(month)}
        </button>
        <Button variant="ghost" aria-label="Próximo mês" onClick={() => setMonth((m) => addMonths(m, 1))}>
          ›
        </Button>
      </div>

      <div className="mb-4 grid grid-cols-3 gap-2">
        <Summary label="Receitas" value={income} tone="text-emerald-600" />
        <Summary label="Despesas" value={expense} tone="text-red-600" />
        <Summary
          label="Resultado"
          value={income - expense}
          tone={income - expense < 0 ? 'text-red-600' : 'text-slate-900'}
        />
      </div>

      {!accounts.isLoading && !hasAccounts ? (
        <EmptyState
          title="Cadastre uma conta primeiro"
          description="Todo lançamento precisa estar ligado a uma conta."
          action={
            <Link to="/contas" className="font-semibold text-brand-700">
              Ir para Contas →
            </Link>
          }
        />
      ) : transactions.isLoading ? (
        <ListSkeleton />
      ) : transactions.error ? (
        <Alert tone="error">{dbErrorMessage(transactions.error)}</Alert>
      ) : rows.length === 0 ? (
        <EmptyState
          title="Nenhum lançamento neste mês"
          action={<Button onClick={() => setEditing('new')}>Adicionar lançamento</Button>}
        />
      ) : (
        <div className="flex flex-col gap-4 pb-20 sm:pb-0">
          {byDay.map(([day, items]) => (
            <div key={day}>
              <h2 className="mb-1 px-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
                {formatDayHeading(day)}
              </h2>
              <Card>
                <ul className="divide-y divide-slate-100">
                  {items.map((t) => (
                    <TransactionRow
                      key={t.id}
                      transaction={t}
                      category={t.category_id ? categoryById.get(t.category_id) : undefined}
                      where={whereLabel(t)}
                      onClick={() => setEditing(t)}
                      onTogglePaid={t.credit_card_id ? undefined : () => setPaid.mutate({ id: t.id, paid: !t.paid })}
                    />
                  ))}
                </ul>
              </Card>
            </div>
          ))}
        </div>
      )}

      {hasAccounts && (
        <button
          onClick={() => setEditing('new')}
          aria-label="Novo lançamento"
          className="fixed bottom-20 right-4 z-30 flex h-14 w-14 items-center justify-center rounded-full bg-brand-700 text-3xl text-white shadow-lg sm:hidden"
        >
          +
        </button>
      )}

      {editing && (
        <TransactionEditor
          transaction={editing === 'new' ? null : editing}
          defaultDate={month === firstDayOfMonth(todayIso()) ? todayIso() : month}
          onClose={() => setEditing(null)}
        />
      )}
    </section>
  )
}

function Summary({ label, value, tone }: { label: string; value: number; tone: string }) {
  return (
    <Card className="p-3">
      <p className="text-xs text-slate-500">{label}</p>
      <p className={`truncate text-sm font-bold tabular-nums sm:text-base ${tone}`}>{formatCents(value)}</p>
    </Card>
  )
}
