import { addDays, firstDayOfMonth, lastDayOfMonth } from '../../lib/dates'
import type { Transaction } from '../../types/database'
import { accountEffect, paidDate } from '../reports/reports'

/** Efeito de um lançamento na soma das contas incluídas no saldo total. */
export function effectOnAccounts(t: Transaction, includedIds: Set<string>): number {
  let total = 0
  if (t.account_id && includedIds.has(t.account_id)) total += accountEffect(t, t.account_id)
  if (t.transfer_account_id && includedIds.has(t.transfer_account_id)) total += accountEffect(t, t.transfer_account_id)
  return total
}

export interface InvoiceDue {
  due_date: string
  remaining_cents: number
}

export interface MonthBalanceInput {
  /** Saldo atual das contas incluídas (soma de todos os lançamentos pagos) */
  current_cents: number
  includedIds: Set<string>
  /** Lançamentos com data ou pagamento a partir do 1º dia do mês */
  fromMonthStart: Transaction[]
  /** Todos os lançamentos pendentes, de qualquer data */
  unpaid: Transaction[]
  /** Faturas com saldo a pagar */
  invoices: InvoiceDue[]
  month: string
  today: string
}

export type MonthTense = 'past' | 'current' | 'future'

export interface MonthBalances {
  tense: MonthTense
  /** Saldo no início do mês (realizado; previsto se o mês é futuro) */
  start_cents: number
  /** Saldo hoje (mês atual) ou no fim do mês (mês passado) */
  now_cents: number | null
  /** Saldo previsto no último dia do mês (mês atual ou futuro) */
  projected_cents: number | null
  /** Saldo dia a dia: realizado até hoje, previsto depois */
  daily: { date: string; cents: number; projected: boolean }[]
}

/**
 * Saldos do mês a partir do saldo atual:
 * - realizado(d) = atual − pagos com pagamento depois de d
 * - previsto(d) = realizado(d) + pendentes até d − faturas que vencem até d
 */
export function monthBalances(input: MonthBalanceInput): MonthBalances {
  const { current_cents, includedIds, fromMonthStart, unpaid, invoices, month, today } = input
  const first = firstDayOfMonth(month)
  const last = lastDayOfMonth(month)
  const tense: MonthTense = last < today ? 'past' : first > today ? 'future' : 'current'

  const paid = fromMonthStart
    .filter((t) => t.paid)
    .map((t) => ({ date: paidDate(t), v: effectOnAccounts(t, includedIds) }))
  const pending = unpaid.map((t) => ({ date: t.date, v: effectOnAccounts(t, includedIds) }))

  const realized = (d: string) => current_cents - paid.filter((p) => p.date > d).reduce((s, p) => s + p.v, 0)
  const projected = (d: string) =>
    realized(d) +
    pending.filter((p) => p.date <= d).reduce((s, p) => s + p.v, 0) -
    invoices.filter((i) => i.due_date <= d).reduce((s, i) => s + i.remaining_cents, 0)

  const dayBefore = addDays(first, -1)
  const daily: MonthBalances['daily'] = []
  for (let d = first; d <= last; d = addDays(d, 1)) {
    const isProjected = d > today
    daily.push({ date: d, cents: isProjected ? projected(d) : realized(d), projected: isProjected })
  }

  return {
    tense,
    start_cents: tense === 'future' ? projected(dayBefore) : realized(dayBefore),
    now_cents: tense === 'past' ? realized(last) : tense === 'current' ? realized(today) : null,
    projected_cents: tense === 'past' ? null : projected(last),
    daily,
  }
}

/**
 * Saldo de uma conta no fim do dia `date`.
 * Realizado: saldo atual − pagos depois da data.
 * Previsto (date no futuro): soma também os pendentes da conta até a data.
 */
export function accountBalanceAt(
  accountId: string,
  current_cents: number,
  fromMonthStart: Transaction[],
  unpaid: Transaction[],
  date: string,
  today: string,
): number {
  const after = fromMonthStart
    .filter((t) => t.paid && paidDate(t) > date)
    .reduce((s, t) => s + accountEffect(t, accountId), 0)
  const realized = current_cents - after
  if (date <= today) return realized
  return realized + unpaid.filter((t) => t.date <= date).reduce((s, t) => s + accountEffect(t, accountId), 0)
}
