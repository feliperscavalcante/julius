import { addDays, firstDayOfMonth, lastDayOfMonth, parseIso } from '../../lib/dates'
import type { Transaction } from '../../types/database'

/** Semanas do mês, de domingo a sábado; dias de fora do mês são null. */
export function calendarWeeks(month: string): (string | null)[][] {
  const first = firstDayOfMonth(month)
  const last = lastDayOfMonth(month)
  const { year, month: m, day } = parseIso(first)
  const lead = new Date(Date.UTC(year, m - 1, day)).getUTCDay()
  const cells: (string | null)[] = Array.from({ length: lead }, () => null)
  for (let d = first; d <= last; d = addDays(d, 1)) cells.push(d)
  while (cells.length % 7 !== 0) cells.push(null)
  const weeks: (string | null)[][] = []
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7))
  return weeks
}

export interface DayMarks {
  income_cents: number
  expense_cents: number
  /** Há receita ou despesa em conta ainda não paga */
  pending: boolean
  /** Há fatura vencendo no dia */
  invoice: boolean
}

/** Marcadores de cada dia: receitas, despesas, pendências e vencimentos de fatura. */
export function dayMarks(transactions: Transaction[], invoiceDueDates: string[]): Map<string, DayMarks> {
  const marks = new Map<string, DayMarks>()
  const get = (date: string) => {
    let m = marks.get(date)
    if (!m) {
      m = { income_cents: 0, expense_cents: 0, pending: false, invoice: false }
      marks.set(date, m)
    }
    return m
  }
  for (const t of transactions) {
    if (t.kind !== 'income' && t.kind !== 'expense') continue
    const m = get(t.date)
    if (t.kind === 'income') m.income_cents += t.amount_cents
    else m.expense_cents += t.amount_cents
    if (!t.paid && !t.credit_card_id) m.pending = true
  }
  for (const d of invoiceDueDates) get(d).invoice = true
  return marks
}
