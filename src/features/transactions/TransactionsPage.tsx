import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Alert, Button, Card, ColorDot, EmptyState, PageHeader } from '../../components/ui'
import { addMonths, firstDayOfMonth, formatDayHeading, formatMonth, todayIso } from '../../lib/dates'
import { dbErrorMessage } from '../../lib/dbErrors'
import { formatCents } from '../../lib/money'
import type { Transaction } from '../../types/database'
import { useAccounts } from '../accounts/api'
import { useCategories } from '../categories/api'
import { useMonthTransactions, useSetPaid } from './api'
import TransactionForm from './TransactionForm'

export default function TransactionsPage() {
  const [month, setMonth] = useState(() => firstDayOfMonth(todayIso()))
  const [editing, setEditing] = useState<Transaction | 'new' | null>(null)

  const transactions = useMonthTransactions(month)
  const accounts = useAccounts()
  const categories = useCategories()
  const setPaid = useSetPaid()

  const accountName = useMemo(() => new Map((accounts.data ?? []).map((a) => [a.id, a.name])), [accounts.data])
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
        <Summary label="Resultado" value={income - expense} tone={income - expense < 0 ? 'text-red-600' : 'text-slate-900'} />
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
        <p className="text-slate-500">Carregando...</p>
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
                  {items.map((t) => {
                    const category = t.category_id ? categoryById.get(t.category_id) : undefined
                    const sign = t.kind === 'income' ? '+' : t.kind === 'expense' ? '−' : ''
                    const amountTone =
                      t.kind === 'income' ? 'text-emerald-600' : t.kind === 'expense' ? 'text-slate-900' : 'text-slate-500'
                    const where =
                      t.kind === 'transfer'
                        ? `${accountName.get(t.account_id ?? '') ?? '?'} → ${accountName.get(t.transfer_account_id ?? '') ?? '?'}`
                        : accountName.get(t.account_id ?? '') ?? ''
                    return (
                      <li key={t.id} className="flex items-center gap-3 px-4 py-3">
                        <button className="flex min-w-0 flex-1 items-center gap-3 text-left" onClick={() => setEditing(t)}>
                          <ColorDot
                            color={category?.color ?? '#64748b'}
                            icon={t.kind === 'transfer' ? '⇄' : category?.icon}
                          />
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-medium">
                              {t.description}
                              {t.recurrence === 'installment' && (
                                <span className="ml-1 text-xs font-normal text-slate-500">
                                  {t.installment_number}/{t.installment_total}
                                </span>
                              )}
                              {t.recurrence === 'fixed' && (
                                <span className="ml-1 text-xs font-normal text-slate-500">fixo</span>
                              )}
                            </p>
                            <p className="truncate text-xs text-slate-500">
                              {category ? `${category.name} · ` : ''}
                              {where}
                            </p>
                          </div>
                          <span className={`shrink-0 font-semibold tabular-nums ${amountTone} ${t.paid ? '' : 'opacity-60'}`}>
                            {sign} {formatCents(t.amount_cents)}
                          </span>
                        </button>
                        <button
                          onClick={() => setPaid.mutate({ id: t.id, paid: !t.paid })}
                          aria-label={t.paid ? 'Marcar como pendente' : 'Marcar como pago'}
                          title={t.paid ? 'Pago' : 'Pendente'}
                          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 text-xs ${
                            t.paid ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-300 text-transparent'
                          }`}
                        >
                          ✓
                        </button>
                      </li>
                    )
                  })}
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
        <TransactionForm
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
