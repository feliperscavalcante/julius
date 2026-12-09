/*
 * Resumo diário dos lembretes de vencimento.
 * Código puro (sem supabase nem navegador): é usado pela função "lembretes"
 * no servidor e testado aqui no app.
 */
import { addDays } from '../../lib/dates'
import { invoiceDueDate, type CardDays } from '../cards/invoice'

/** Dias em relação ao vencimento em que o lembrete aparece (negativo = antes). */
export const REMINDER_OFFSETS = [-2, 0, 1, 3, 7] as const

export interface ReminderItem {
  kind: 'expense' | 'income' | 'invoice'
  description: string
  amount_cents: number
  due: string
}

export interface PendingTransaction {
  kind: string
  description: string
  amount_cents: number
  date: string
  paid: boolean
  credit_card_id: string | null
}

export interface InvoiceRow {
  credit_card_id: string
  invoice_month: string
  purchases_cents: number
  credits_cents: number
  payments_cents: number
}

export interface CardRow extends CardDays {
  id: string
  name: string
  archived: boolean
}

/** Dias entre o vencimento e hoje (hoje − vencimento). */
export function daysLate(due: string, today: string): number {
  const toUtc = (iso: string) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10))
  return Math.round((toUtc(today) - toUtc(due)) / 86_400_000)
}

/** Janela de datas que pode gerar lembrete hoje (para filtrar no banco). */
export function reminderWindow(today: string): { from: string; to: string } {
  return { from: addDays(today, -Math.max(...REMINDER_OFFSETS)), to: addDays(today, -Math.min(...REMINDER_OFFSETS)) }
}

/** Itens que merecem lembrete hoje: só o que ainda não foi pago/recebido. */
export function reminderItems(
  transactions: PendingTransaction[],
  invoices: InvoiceRow[],
  cards: CardRow[],
  today: string,
): ReminderItem[] {
  const hits = (due: string) => (REMINDER_OFFSETS as readonly number[]).includes(daysLate(due, today))
  const items: ReminderItem[] = []

  for (const t of transactions) {
    if (t.paid || t.credit_card_id || (t.kind !== 'expense' && t.kind !== 'income')) continue
    if (hits(t.date))
      items.push({ kind: t.kind, description: t.description, amount_cents: t.amount_cents, due: t.date })
  }

  const cardById = new Map(cards.filter((c) => !c.archived).map((c) => [c.id, c]))
  for (const i of invoices) {
    const card = cardById.get(i.credit_card_id)
    if (!card) continue
    const remaining = i.purchases_cents - i.credits_cents - i.payments_cents
    if (remaining <= 0) continue
    const due = invoiceDueDate(i.invoice_month, card)
    if (hits(due)) items.push({ kind: 'invoice', description: `Fatura ${card.name}`, amount_cents: remaining, due })
  }

  // Vencidas primeiro, depois hoje, depois as próximas
  return items.sort((a, b) => a.due.localeCompare(b.due) || b.amount_cents - a.amount_cents)
}

function brl(cents: number): string {
  return (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

function when(item: ReminderItem, today: string): string {
  const late = daysLate(item.due, today)
  const income = item.kind === 'income'
  if (late > 0)
    return income
      ? `Atrasada há ${late} ${late === 1 ? 'dia' : 'dias'}`
      : `Vencida há ${late} ${late === 1 ? 'dia' : 'dias'}`
  if (late === 0) return income ? 'Receber hoje' : 'Vence hoje'
  return income ? `Receber em ${-late} dias` : `Vence em ${-late} dias`
}

export interface Digest {
  title: string
  body: string
  count: number
}

const MAX_LINES = 4

/** Texto da notificação; null quando não há nada para avisar. */
export function buildDigest(items: ReminderItem[], today: string, hideValues = false): Digest | null {
  if (items.length === 0) return null
  const lines = items
    .slice(0, MAX_LINES)
    .map((i) => `${when(i, today)}: ${i.description}${hideValues ? '' : ` ${brl(i.amount_cents)}`}`)
  if (items.length > MAX_LINES) lines.push(`e mais ${items.length - MAX_LINES}`)
  const late = items.filter((i) => daysLate(i.due, today) > 0).length
  const title =
    items.length === 1
      ? 'Julius · 1 lembrete'
      : `Julius · ${items.length} lembretes${late ? ` (${late} ${late === 1 ? 'atrasado' : 'atrasados'})` : ''}`
  return { title, body: lines.join('\n'), count: items.length }
}

/** Data de hoje no fuso de Brasília (o servidor roda em UTC). */
export function todayInSaoPaulo(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now)
}
