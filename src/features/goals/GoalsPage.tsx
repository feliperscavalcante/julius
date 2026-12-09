import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useFeedback } from '../../components/feedback/FeedbackContext'
import MoneyInput from '../../components/MoneyInput'
import { ChipPicker } from '../../components/pickers'
import {
  Alert,
  Button,
  Card,
  ColorDot,
  ColorPicker,
  EmptyState,
  ListSkeleton,
  Modal,
  PageHeader,
  TextField,
} from '../../components/ui'
import { formatMonth, todayIso } from '../../lib/dates'
import { dbErrorMessage } from '../../lib/dbErrors'
import { formatCents } from '../../lib/money'
import type { Goal } from '../../types/database'
import { useAccountBalances, useAccounts } from '../accounts/api'
import { useDataOwner } from '../sharing/DataOwnerContext'
import { useDeleteGoal, useGoals, useSaveGoal } from './api'
import { goalProgress, type GoalProgress } from './progress'

export default function GoalsPage() {
  const { readOnly } = useDataOwner()
  const goals = useGoals()
  const accounts = useAccounts()
  const balances = useAccountBalances()
  const [editing, setEditing] = useState<Goal | 'new' | null>(null)
  const today = todayIso()

  const accountName = new Map((accounts.data ?? []).map((a) => [a.id, a.name]))
  const hasAccounts = (accounts.data ?? []).some((a) => !a.archived)

  return (
    <section>
      <PageHeader
        title="Objetivos"
        action={!readOnly && hasAccounts && <Button onClick={() => setEditing('new')}>+ Novo objetivo</Button>}
      />

      {goals.isLoading || accounts.isLoading ? (
        <ListSkeleton rows={2} />
      ) : goals.error ? (
        <Alert tone="error">{dbErrorMessage(goals.error)}</Alert>
      ) : !hasAccounts ? (
        <EmptyState
          title="Cadastre uma conta primeiro"
          description="O progresso de cada objetivo é o saldo de uma conta. Dica: crie uma conta só para guardar o dinheiro do objetivo."
          action={
            !readOnly && (
              <Link to="/contas" className="font-semibold text-brand-700">
                Ir para Contas →
              </Link>
            )
          }
        />
      ) : (goals.data ?? []).length === 0 ? (
        <EmptyState
          title="Nenhum objetivo ainda"
          description="Viagem, reserva de emergência, carro novo... Defina quanto quer juntar e acompanhe pelo saldo de uma conta."
          action={!readOnly && <Button onClick={() => setEditing('new')}>Criar objetivo</Button>}
        />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {(goals.data ?? []).map((goal) => {
            const progress = goalProgress(goal, balances.data?.get(goal.account_id ?? '') ?? 0, today)
            return (
              <button
                key={goal.id}
                className="text-left"
                onClick={() => !readOnly && setEditing(goal)}
                disabled={readOnly}
              >
                <Card className="p-4">
                  <div className="flex items-center gap-3">
                    <ColorDot color={goal.color} icon={goal.icon || '🎯'} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{goal.name}</p>
                      <p className="truncate text-xs text-slate-500">
                        Conta: {accountName.get(goal.account_id ?? '') ?? 'não definida'}
                      </p>
                    </div>
                    <span className="text-sm font-bold tabular-nums">{Math.floor(progress.percent)}%</span>
                  </div>
                  <div
                    className="mt-3 h-2.5 overflow-hidden rounded-full bg-slate-100"
                    role="progressbar"
                    aria-valuenow={Math.floor(progress.percent)}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label={`Progresso de ${goal.name}`}
                  >
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${progress.percent}%`, backgroundColor: goal.color }}
                    />
                  </div>
                  <p className="mt-2 text-sm tabular-nums">
                    <strong>{formatCents(progress.saved_cents)}</strong>
                    <span className="text-slate-500"> de {formatCents(goal.target_cents)}</span>
                  </p>
                  <StatusLine goal={goal} progress={progress} />
                </Card>
              </button>
            )
          })}
        </div>
      )}

      {editing && <GoalForm goal={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </section>
  )
}

function StatusLine({ goal, progress }: { goal: Goal; progress: GoalProgress }) {
  const base = 'mt-1 text-xs'
  switch (progress.status) {
    case 'achieved':
      return <p className={`${base} font-semibold text-emerald-700`}>🎉 Objetivo atingido!</p>
    case 'overdue':
      return (
        <p className={`${base} text-red-600`}>
          O prazo ({formatMonth(goal.target_date!).toLowerCase()}) passou. Faltam{' '}
          {formatCents(progress.remaining_cents)}.
        </p>
      )
    case 'no_date':
      return (
        <p className={`${base} text-slate-500`}>Faltam {formatCents(progress.remaining_cents)}. Sem data definida.</p>
      )
    default:
      return (
        <p className={`${base} text-slate-600`}>
          Guarde <strong>{formatCents(progress.per_month_cents!)}/mês</strong> até{' '}
          {formatMonth(goal.target_date!).toLowerCase()} ({progress.months_left}{' '}
          {progress.months_left === 1 ? 'mês' : 'meses'}).
        </p>
      )
  }
}

function GoalForm({ goal, onClose }: { goal: Goal | null; onClose: () => void }) {
  const accounts = useAccounts()
  const save = useSaveGoal()
  const remove = useDeleteGoal()
  const { toast, confirm } = useFeedback()

  const [name, setName] = useState(goal?.name ?? '')
  const [icon, setIcon] = useState(goal?.icon ?? '')
  const [target, setTarget] = useState<number | null>(goal?.target_cents ?? null)
  const [targetDate, setTargetDate] = useState(goal?.target_date ?? '')
  const [accountId, setAccountId] = useState(goal?.account_id ?? '')
  const [color, setColor] = useState(goal?.color ?? '#f59e0b')
  const [error, setError] = useState<string | null>(null)

  const accountOptions = (accounts.data ?? [])
    .filter((a) => !a.archived || a.id === goal?.account_id)
    .map((a) => ({ value: a.id, label: a.name, icon: '🏦', color: a.color }))

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (!target || target <= 0) return setError('Informe quanto você quer juntar.')
    if (!accountId) return setError('Escolha a conta onde o dinheiro do objetivo fica guardado.')
    try {
      await save.mutateAsync({
        id: goal?.id,
        name: name.trim(),
        icon: icon.trim() || null,
        target_cents: target,
        target_date: targetDate || null,
        account_id: accountId,
        color,
      })
      onClose()
      toast(goal ? 'Objetivo atualizado' : 'Objetivo criado')
    } catch (err) {
      setError(dbErrorMessage(err))
    }
  }

  async function handleDelete() {
    if (!goal) return
    const ok = await confirm({
      title: `Excluir o objetivo "${goal.name}"?`,
      message: 'A conta e o dinheiro guardado nela não são afetados.',
      confirmLabel: 'Excluir',
      tone: 'danger',
    })
    if (!ok) return
    try {
      await remove.mutateAsync(goal.id)
      onClose()
      toast('Objetivo excluído')
    } catch (err) {
      setError(dbErrorMessage(err))
    }
  }

  return (
    <Modal
      open
      title={goal ? 'Editar objetivo' : 'Novo objetivo'}
      onClose={onClose}
      footer={
        <Button type="submit" form="goal-form" className="w-full" disabled={save.isPending}>
          {save.isPending ? 'Salvando...' : 'Salvar'}
        </Button>
      }
    >
      <form id="goal-form" onSubmit={handleSubmit} className="flex flex-col gap-4">
        <TextField
          id="goal-name"
          label="Nome"
          required
          maxLength={60}
          placeholder="Ex.: Viagem de férias"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <TextField
          id="goal-icon"
          label="Ícone (emoji, opcional)"
          maxLength={4}
          placeholder="✈️"
          value={icon}
          onChange={(e) => setIcon(e.target.value)}
        />
        <MoneyInput id="goal-target" label="Quanto quer juntar" required value={target} onChange={setTarget} />
        <TextField
          id="goal-date"
          label="Até quando (opcional)"
          type="date"
          hint="Com uma data, o Julius calcula quanto guardar por mês."
          value={targetDate}
          onChange={(e) => setTargetDate(e.target.value)}
        />
        <ChipPicker
          label="Conta do objetivo"
          options={accountOptions}
          value={accountId}
          onChange={setAccountId}
          hint="O progresso é o saldo desta conta. Dica: crie uma conta só para este objetivo."
        />
        <ColorPicker value={color} onChange={setColor} />
        {error && <Alert tone="error">{error}</Alert>}
        {goal && (
          <Button type="button" variant="secondary" className="text-red-600" onClick={() => void handleDelete()}>
            Excluir objetivo
          </Button>
        )}
      </form>
    </Modal>
  )
}
