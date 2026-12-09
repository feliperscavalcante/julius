import { Plus, Search, SlidersHorizontal } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Alert, Button, Card, EmptyState, ListSkeleton, PageHeader, SelectField } from '../../components/ui'
import { addMonths, firstDayOfMonth, formatDayHeading, formatMonth, todayIso } from '../../lib/dates'
import { dbErrorMessage } from '../../lib/dbErrors'
import { formatCents } from '../../lib/money'
import type { Transaction } from '../../types/database'
import { useAccounts } from '../accounts/api'
import { useCards } from '../cards/api'
import { useCategories } from '../categories/api'
import { useMonthTransactions, useSearchTransactions, useSetPaid } from './api'
import {
  activeFilterCount,
  EMPTY_FILTERS,
  filterTransactions,
  type KindFilter,
  type TransactionFilters,
} from './filters'
import TransactionEditor from './TransactionEditor'
import TransactionRow from './TransactionRow'
import { useDataOwner } from '../sharing/DataOwnerContext'

const KIND_OPTIONS: { value: KindFilter; label: string }[] = [
  { value: 'all', label: 'Todos' },
  { value: 'expense', label: 'Despesas' },
  { value: 'income', label: 'Receitas' },
  { value: 'transfer', label: 'Transferências' },
]

export default function TransactionsPage() {
  const { readOnly } = useDataOwner()
  const [month, setMonth] = useState(() => firstDayOfMonth(todayIso()))
  const [editing, setEditing] = useState<Transaction | 'new' | null>(null)
  const [search, setSearch] = useState('')
  const [filters, setFilters] = useState<TransactionFilters>(EMPTY_FILTERS)
  const [showFilters, setShowFilters] = useState(false)

  const searching = search.trim().length >= 2
  const monthQuery = useMonthTransactions(month)
  const searchQuery = useSearchTransactions(search)
  const transactions = searching ? searchQuery : monthQuery

  const accounts = useAccounts()
  const cards = useCards()
  const categories = useCategories()
  const setPaid = useSetPaid()

  const accountName = useMemo(() => new Map((accounts.data ?? []).map((a) => [a.id, a.name])), [accounts.data])
  const cardById = useMemo(() => new Map((cards.data ?? []).map((c) => [c.id, c])), [cards.data])
  const categoryById = useMemo(() => new Map((categories.data ?? []).map((c) => [c.id, c])), [categories.data])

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

  const rows = useMemo(
    () => filterTransactions(transactions.data ?? [], filters, categories.data ?? []),
    [transactions.data, filters, categories.data],
  )
  const income = rows.filter((t) => t.kind === 'income').reduce((s, t) => s + t.amount_cents, 0)
  const expense = rows.filter((t) => t.kind === 'expense').reduce((s, t) => s + t.amount_cents, 0)

  const byDay = useMemo(() => {
    const groups = new Map<string, Transaction[]>()
    for (const t of rows) groups.set(t.date, [...(groups.get(t.date) ?? []), t])
    return [...groups.entries()].sort(([a], [b]) => b.localeCompare(a))
  }, [rows])

  const hasAccounts = (accounts.data ?? []).some((a) => !a.archived)
  const canEdit = hasAccounts && !readOnly
  const filterCount = activeFilterCount(filters)
  const narrowed = searching || filterCount > 0

  const sourceOptions = [
    ...(accounts.data ?? []).filter((a) => !a.archived).map((a) => ({ value: `acc:${a.id}`, label: `🏦 ${a.name}` })),
    ...(cards.data ?? []).filter((c) => !c.archived).map((c) => ({ value: `card:${c.id}`, label: `💳 ${c.name}` })),
  ]
  const categoryOptions = (categories.data ?? [])
    .filter((c) => !c.archived && !c.parent_id)
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))

  return (
    <section>
      <PageHeader
        title="Lançamentos"
        action={
          canEdit && (
            <span className="hidden sm:block">
              <Button onClick={() => setEditing('new')}>+ Novo lançamento</Button>
            </span>
          )
        }
      />

      {/* Busca e filtros */}
      <div className="mb-3 flex gap-2">
        <div className="relative flex-1">
          <Search
            aria-hidden="true"
            size={18}
            className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-slate-400"
          />
          <input
            type="search"
            aria-label="Buscar lançamentos pela descrição"
            placeholder="Buscar lançamentos"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-11 w-full rounded-xl border border-slate-300 bg-white pr-3 pl-10 text-base outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
          />
        </div>
        <Button
          variant="secondary"
          aria-expanded={showFilters}
          onClick={() => setShowFilters((v) => !v)}
          className={filterCount ? 'ring-2 ring-brand-600' : ''}
        >
          <SlidersHorizontal aria-hidden="true" size={16} className="mr-1.5" />
          Filtros{filterCount ? ` (${filterCount})` : ''}
        </Button>
      </div>

      {showFilters && (
        <Card className="mb-3 flex flex-col gap-3 p-4">
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Tipo de lançamento">
            {KIND_OPTIONS.map((o) => (
              <button
                key={o.value}
                type="button"
                role="radio"
                aria-checked={filters.kind === o.value}
                onClick={() => setFilters((f) => ({ ...f, kind: o.value }))}
                className={`h-9 rounded-full px-3.5 text-sm font-medium ${
                  filters.kind === o.value ? 'bg-brand-700 text-white' : 'bg-white text-slate-700 ring-1 ring-slate-300'
                }`}
              >
                {o.label}
              </button>
            ))}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <SelectField
              id="filter-source"
              label="Conta ou cartão"
              value={filters.source}
              onChange={(e) => setFilters((f) => ({ ...f, source: e.target.value }))}
            >
              <option value="">Todos</option>
              {sourceOptions.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </SelectField>
            <SelectField
              id="filter-category"
              label="Categoria"
              value={filters.categoryId}
              onChange={(e) => setFilters((f) => ({ ...f, categoryId: e.target.value }))}
            >
              <option value="">Todas</option>
              {categoryOptions.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.icon ? `${c.icon} ` : ''}
                  {c.name}
                </option>
              ))}
            </SelectField>
          </div>
          {filterCount > 0 && (
            <button
              className="self-start text-sm font-semibold text-brand-700"
              onClick={() => setFilters(EMPTY_FILTERS)}
            >
              Limpar filtros
            </button>
          )}
        </Card>
      )}

      {searching ? (
        <p className="mb-3 px-1 text-sm text-slate-600">
          Resultados para <strong>“{search.trim()}”</strong> em todos os meses
          {searchQuery.data?.length === 100 && ' (mostrando os 100 mais recentes)'}
        </p>
      ) : (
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
      )}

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
        narrowed ? (
          <EmptyState
            title="Nada encontrado"
            description="Tente outro termo ou limpe os filtros."
            action={
              <Button
                variant="secondary"
                onClick={() => {
                  setSearch('')
                  setFilters(EMPTY_FILTERS)
                }}
              >
                Limpar busca e filtros
              </Button>
            }
          />
        ) : (
          <EmptyState
            title="Nenhum lançamento neste mês"
            action={!readOnly && <Button onClick={() => setEditing('new')}>Adicionar lançamento</Button>}
          />
        )
      ) : (
        <div className="flex flex-col gap-4 pb-20 sm:pb-0">
          {byDay.map(([day, items]) => (
            <div key={day}>
              <h2 className="mb-1 px-1 text-xs font-semibold tracking-wide text-slate-500 uppercase">
                {formatDayHeading(day)}
                {searching && ` de ${day.slice(0, 4)}`}
              </h2>
              <Card>
                <ul className="divide-y divide-slate-100">
                  {items.map((t) => (
                    <TransactionRow
                      key={t.id}
                      transaction={t}
                      category={t.category_id ? categoryById.get(t.category_id) : undefined}
                      where={whereLabel(t)}
                      onClick={() => !readOnly && setEditing(t)}
                      onTogglePaid={
                        readOnly || t.credit_card_id ? undefined : () => setPaid.mutate({ id: t.id, paid: !t.paid })
                      }
                    />
                  ))}
                </ul>
              </Card>
            </div>
          ))}
        </div>
      )}

      {canEdit && (
        <button
          onClick={() => setEditing('new')}
          aria-label="Novo lançamento"
          className="fixed right-4 bottom-20 z-30 flex h-14 w-14 items-center justify-center rounded-full bg-brand-700 text-white shadow-lg sm:hidden"
        >
          <Plus aria-hidden="true" size={28} />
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
