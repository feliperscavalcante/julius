import { addMonths, daysInMonth, firstDayOfMonth, parseIso } from '../../lib/dates'

/**
 * Regras de fatura do cartão de crédito.
 *
 * - Cada fatura é identificada pelo MÊS DE VENCIMENTO, sempre no dia 1
 *   (ex.: fatura que vence em 10/03/2027 = "2027-03-01").
 * - Compra feita ANTES do dia de fechamento entra na fatura que fecha
 *   naquele mês. Compra NO dia de fechamento ou depois vai para a seguinte
 *   (o "melhor dia de compra" é o próprio dia de fechamento).
 * - Se o vencimento é depois do fechamento no calendário (ex.: fecha 3,
 *   vence 10), a fatura vence no mesmo mês em que fecha. Caso contrário
 *   (ex.: fecha 25, vence 5), vence no mês seguinte.
 * - Meses curtos: dia 31 vira o último dia do mês.
 */

export interface CardDays {
  closing_day: number
  due_day: number
}

function clampDay(monthIso: string, day: number): string {
  const { year, month } = parseIso(monthIso)
  const d = Math.min(day, daysInMonth(year, month))
  return `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

/** Quantos meses depois do fechamento a fatura vence (0 ou 1). */
function dueOffset(card: CardDays): number {
  return card.due_day > card.closing_day ? 0 : 1
}

/** Mês da fatura (dia 1 do mês de vencimento) em que cai uma compra feita em `purchaseDate`. */
export function invoiceMonthFor(purchaseDate: string, card: CardDays): string {
  const month = firstDayOfMonth(purchaseDate)
  const closingThisMonth = clampDay(month, card.closing_day)
  const closingMonth = purchaseDate < closingThisMonth ? month : addMonths(month, 1)
  return addMonths(closingMonth, dueOffset(card))
}

/** Data de fechamento da fatura. */
export function invoiceClosingDate(invoiceMonth: string, card: CardDays): string {
  return clampDay(addMonths(invoiceMonth, -dueOffset(card)), card.closing_day)
}

/** Data de vencimento da fatura. */
export function invoiceDueDate(invoiceMonth: string, card: CardDays): string {
  return clampDay(invoiceMonth, card.due_day)
}

export type InvoiceStatus = 'open' | 'closed' | 'paid' | 'overdue' | 'future' | 'empty'

export const INVOICE_STATUS_LABELS: Record<InvoiceStatus, string> = {
  open: 'Aberta',
  closed: 'Fechada',
  paid: 'Paga',
  overdue: 'Vencida',
  future: 'Futura',
  empty: 'Sem lançamentos',
}

export interface InvoiceTotals {
  /** Compras menos estornos */
  total_cents: number
  /** Pagamentos já feitos para esta fatura */
  paid_cents: number
}

/**
 * Situação da fatura em `today`.
 * Uma fatura é "futura" quando a compra de hoje ainda não cairia nela.
 */
export function invoiceStatus(
  invoiceMonth: string,
  card: CardDays,
  totals: InvoiceTotals,
  today: string,
): InvoiceStatus {
  const remaining = totals.total_cents - totals.paid_cents
  if (totals.total_cents <= 0 && totals.paid_cents <= 0) return 'empty'
  if (remaining <= 0) return 'paid'

  const closing = invoiceClosingDate(invoiceMonth, card)
  const due = invoiceDueDate(invoiceMonth, card)
  const current = invoiceMonthFor(today, card)

  if (today > due) return 'overdue'
  if (today >= closing) return 'closed'
  if (invoiceMonth > current) return 'future'
  return 'open'
}

/**
 * Fatura que merece atenção agora: a anterior, se já fechou e ainda
 * não foi paga; senão, a que está aberta para compras de hoje.
 */
export function relevantInvoiceMonth(
  card: CardDays,
  today: string,
  totalsOf: (invoiceMonth: string) => InvoiceTotals,
): string {
  const current = invoiceMonthFor(today, card)
  const previous = addMonths(current, -1)
  const status = invoiceStatus(previous, card, totalsOf(previous), today)
  return status === 'closed' || status === 'overdue' ? previous : current
}
