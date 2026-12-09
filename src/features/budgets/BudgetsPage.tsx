import { Copy } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useFeedback } from '../../components/feedback/FeedbackContext'
import MoneyInput from '../../components/MoneyInput'
import { CategoryPicker } from '../../components/pickers'
import { Alert, Button, Card, ColorDot, EmptyState, ListSkeleton, Modal, PageHeader } from '../../components/ui'
import { addMonths, firstDayOfMonth, formatMonth, todayIso } from '../../lib/dates'
import { dbErrorMessage } from '../../lib/dbErrors'
import { formatCents } from '../../lib/money'
import type { Category } from '../../types/database'
import { useCategories } from '../categories/api'
import { useDataOwner } from '../sharing/DataOwnerContext'
import { useMonthTransactions } from '../transactions/api'
import { useBudgets, useCopyBudgets, useDeleteBudget, useSaveBudget } from './api'
import { budgetProgress, type Budget, type BudgetLevel, type BudgetRow } from './progress'

export const LEVEL_BAR: Record<BudgetLevel, string> = {
  ok: 'bg-emerald-500',
  warning: 'bg-amber-500',
  over: 'bg-red-500',
}

export default function BudgetsPage() {
  const { readOnly } = useDataOwner()
  const { toast } = useFeedback()
  const [month, setMonth] = useState(() => firstDayOfMonth(todayIso()))
  const [editing, setEditing] = useState<Budget | 'new' | null>(null)

  const budgets = useBudgets(month)
  const previous = useBudgets(addMonths(month, -1))
  const transactions = useMonthTransactions(month)
  const categories = useCategories()
  const copy = useCopyBudgets()

  const progress = budgetProgress(budgets.data ?? [], transactions.data ?? [], categories.data ?? [], month)
  const totalPct = progress.total_budget_cents ? (progress.total_spent_cents / progress.total_budget_cents) * 100 : 0
  const canCopy = !readOnly && (budgets.data ?? []).length === 0 && (previous.data ?? []).length > 0

  async function handleCopy() {
    try {
      const n = await copy.mutateAsync({ source: previous.data ?? [], target: month })
      toast(
        `${n} ${n === 1 ? 'orçamento copiado' : 'orçamentos copiados'} de ${formatMonth(addMonths(month, -1)).toLowerCase()}`,
      )
    } catch (err) {
      toast(dbErrorMessage(err), { tone: 'error' })
    }
  }

  return (
    <section className="flex flex-col gap-4">
      <PageHeader
        title="Orçamentos"
        action={!readOnly && <Button onClick={() => setEditing('new')}>+ Orçamento</Button>}
      />

      <div className="flex items-center justify-between rounded-2xl bg-white p-2 shadow-sm ring-1 ring-slate-200">
        <Button variant="ghost" aria-label="Mês anterior" onClick={() => setMonth((m) => addMonths(m, -1))}>
          ‹
        </Button>
        <button className="font-semibold" onClick={() => setMonth(firstDayOfMonth(todayIso()))} title="Mês atual">
          {formatMonth(month)}
        </button>
        <Button variant="ghost" aria-label="Próximo mês" onClick={() => setMonth((m) => addMonths(m, 1))}>
          ›
        </Button>
      </div>

      {budgets.isLoading || transactions.isLoading ? (
        <ListSkeleton rows={3} />
      ) : budgets.error ? (
        <Alert tone="error">{dbErrorMessage(budgets.error)}</Alert>
      ) : progress.rows.length === 0 ? (
        <EmptyState
          title={`Sem orçamentos em ${formatMonth(month).toLowerCase()}`}
          description="Defina quanto quer gastar no mês em cada categoria e acompanhe o quanto já usou."
          action={
            !readOnly && (
              <div className="flex flex-col items-center gap-2">
                {canCopy && (
                  <Button onClick={() => void handleCopy()} disabled={copy.isPending}>
                    <Copy aria-hidden="true" size={16} className="mr-1.5" />
                    Copiar de {formatMonth(addMonths(month, -1)).toLowerCase()}
                  </Button>
                )}
                <Button variant={canCopy ? 'secondary' : 'primary'} onClick={() => setEditing('new')}>
                  Criar orçamento
                </Button>
              </div>
            )
          }
        />
      ) : (
        <>
          <Card className="p-5">
            <div className="flex items-baseline justify-between gap-3">
              <p className="text-sm text-slate-600">Total do mês</p>
              <p className="text-sm tabular-nums">
                <strong className="text-lg">{formatCents(progress.total_spent_cents)}</strong>
                <span className="text-slate-500"> de {formatCents(progress.total_budget_cents)}</span>
              </p>
            </div>
            <ProgressBar percent={totalPct} level={totalPct > 100 ? 'over' : totalPct >= 80 ? 'warning' : 'ok'} />
            <p className="mt-1 text-xs text-slate-500">
              {progress.total_budget_cents - progress.total_spent_cents >= 0
                ? `Restam ${formatCents(progress.total_budget_cents - progress.total_spent_cents)}`
                : `Passou ${formatCents(progress.total_spent_cents - progress.total_budget_cents)} do total`}
            </p>
          </Card>

          <Card>
            <ul className="divide-y divide-slate-100">
              {progress.rows.map((row) => (
                <BudgetItem
                  key={row.budget.id}
                  row={row}
                  onClick={readOnly ? undefined : () => setEditing(row.budget)}
                />
              ))}
            </ul>
          </Card>
        </>
      )}

      {editing && (
        <BudgetForm
          budget={editing === 'new' ? null : editing}
          month={month}
          taken={(budgets.data ?? []).map((b) => b.category_id)}
          categories={categories.data ?? []}
          onClose={() => setEditing(null)}
        />
      )}
    </section>
  )
}

export function ProgressBar({ percent, level }: { percent: number; level: BudgetLevel }) {
  return (
    <div
      className="mt-2 h-2.5 overflow-hidden rounded-full bg-slate-100"
      role="progressbar"
      aria-valuenow={Math.round(percent)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div className={`h-full rounded-full ${LEVEL_BAR[level]}`} style={{ width: `${Math.min(percent, 100)}%` }} />
    </div>
  )
}

function BudgetItem({ row, onClick }: { row: BudgetRow; onClick?: () => void }) {
  const c = row.category
  return (
    <li>
      <button className="w-full px-4 py-3 text-left disabled:cursor-default" onClick={onClick} disabled={!onClick}>
        <div className="flex items-center gap-3">
          <ColorDot color={c?.color ?? '#64748b'} icon={c?.icon} />
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline justify-between gap-3">
              <p className="truncate font-medium">{c?.name ?? 'Categoria'}</p>
              <p className="shrink-0 text-sm font-semibold tabular-nums">{Math.round(row.percent)}%</p>
            </div>
            <ProgressBar percent={row.percent} level={row.level} />
            <p className="mt-1 flex justify-between gap-2 text-xs text-slate-500 tabular-nums">
              <span>
                {formatCents(row.spent_cents)} de {formatCents(row.budget.amount_cents)}
              </span>
              <span className={row.level === 'over' ? 'font-semibold text-red-600' : ''}>
                {row.remaining_cents >= 0
                  ? `restam ${formatCents(row.remaining_cents)}`
                  : `passou ${formatCents(-row.remaining_cents)}`}
              </span>
            </p>
          </div>
        </div>
      </button>
    </li>
  )
}

function BudgetForm({
  budget,
  month,
  taken,
  categories,
  onClose,
}: {
  budget: Budget | null
  month: string
  taken: string[]
  categories: Category[]
  onClose: () => void
}) {
  const save = useSaveBudget()
  const remove = useDeleteBudget()
  const { toast, confirm } = useFeedback()
  const [categoryId, setCategoryId] = useState(budget?.category_id ?? '')
  const [amount, setAmount] = useState<number | null>(budget?.amount_cents ?? null)
  const [error, setError] = useState<string | null>(null)

  // Só categorias principais de despesa, sem orçamento neste mês (exceto a atual)
  const options = categories.filter(
    (c) =>
      c.kind === 'expense' && !c.parent_id && !c.archived && (c.id === budget?.category_id || !taken.includes(c.id)),
  )
  const category = categories.find((c) => c.id === categoryId)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (!categoryId) return setError('Escolha a categoria.')
    if (!amount || amount <= 0) return setError('Informe o limite do mês.')
    try {
      await save.mutateAsync({ id: budget?.id, category_id: categoryId, month, amount_cents: amount })
      onClose()
      toast(budget ? 'Orçamento atualizado' : 'Orçamento criado')
    } catch (err) {
      setError(dbErrorMessage(err))
    }
  }

  async function handleDelete() {
    if (!budget) return
    const ok = await confirm({
      title: `Remover o orçamento de ${category?.name ?? 'categoria'}?`,
      message: `Só o orçamento de ${formatMonth(month).toLowerCase()} é removido. Os lançamentos não mudam.`,
      confirmLabel: 'Remover',
      tone: 'danger',
    })
    if (!ok) return
    try {
      await remove.mutateAsync(budget.id)
      onClose()
      toast('Orçamento removido')
    } catch (err) {
      setError(dbErrorMessage(err))
    }
  }

  return (
    <Modal
      open
      title={`${budget ? 'Editar' : 'Novo'} orçamento · ${formatMonth(month)}`}
      onClose={onClose}
      footer={
        <Button type="submit" form="budget-form" className="w-full" disabled={save.isPending}>
          {save.isPending ? 'Salvando...' : 'Salvar'}
        </Button>
      }
    >
      <form id="budget-form" onSubmit={handleSubmit} className="flex flex-col gap-4">
        {budget ? (
          <p className="flex items-center gap-2 font-medium">
            <ColorDot color={category?.color ?? '#64748b'} icon={category?.icon} /> {category?.name}
          </p>
        ) : options.length === 0 ? (
          <Alert tone="success">Todas as categorias de despesa já têm orçamento neste mês.</Alert>
        ) : (
          <CategoryPicker label="Categoria" categories={options} value={categoryId} onChange={setCategoryId} />
        )}
        <MoneyInput
          id="budget-amount"
          label="Limite para o mês"
          required
          hint="Inclui as despesas das subcategorias, em conta e no cartão."
          value={amount}
          onChange={setAmount}
        />
        {error && <Alert tone="error">{error}</Alert>}
        {budget && (
          <Button type="button" variant="secondary" className="text-red-600" onClick={() => void handleDelete()}>
            Remover orçamento
          </Button>
        )}
      </form>
    </Modal>
  )
}
