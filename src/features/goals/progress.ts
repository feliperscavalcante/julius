import { parseIso } from '../../lib/dates'

export type GoalStatus = 'achieved' | 'in_progress' | 'overdue' | 'no_date'

export interface GoalProgress {
  saved_cents: number
  /** 0 a 100 (limitado) */
  percent: number
  remaining_cents: number
  /** Meses até a data-alvo, contando o mês atual; null sem data */
  months_left: number | null
  /** Quanto guardar por mês para chegar na data; null sem data ou já atingido */
  per_month_cents: number | null
  status: GoalStatus
}

/** Meses entre hoje e a data-alvo, contando o mês atual (mínimo 1 se a data ainda não passou). */
export function monthsUntil(today: string, target: string): number {
  const a = parseIso(today)
  const b = parseIso(target)
  const diff = (b.year - a.year) * 12 + (b.month - a.month)
  return diff + 1
}

/**
 * Progresso de um objetivo ligado a uma conta: o valor guardado é o saldo
 * atual da conta (negativo conta como zero).
 */
export function goalProgress(
  goal: { target_cents: number; target_date: string | null },
  accountBalanceCents: number,
  today: string,
): GoalProgress {
  const saved = Math.max(accountBalanceCents, 0)
  const remaining = Math.max(goal.target_cents - saved, 0)
  const percent = goal.target_cents > 0 ? Math.min(100, (saved / goal.target_cents) * 100) : 0

  if (remaining === 0) {
    return {
      saved_cents: saved,
      percent: 100,
      remaining_cents: 0,
      months_left: null,
      per_month_cents: null,
      status: 'achieved',
    }
  }
  if (!goal.target_date) {
    return {
      saved_cents: saved,
      percent,
      remaining_cents: remaining,
      months_left: null,
      per_month_cents: null,
      status: 'no_date',
    }
  }
  if (goal.target_date < today) {
    return {
      saved_cents: saved,
      percent,
      remaining_cents: remaining,
      months_left: 0,
      per_month_cents: null,
      status: 'overdue',
    }
  }
  const months = monthsUntil(today, goal.target_date)
  return {
    saved_cents: saved,
    percent,
    remaining_cents: remaining,
    months_left: months,
    per_month_cents: Math.ceil(remaining / months),
    status: 'in_progress',
  }
}
