import { useMemo, useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { Alert, Button, Card, EmptyState, ListSkeleton } from '../../components/ui'
import { addMonths, formatMonth, formatShortDate, todayIso } from '../../lib/dates'
import { dbErrorMessage } from '../../lib/dbErrors'
import { formatCents } from '../../lib/money'
import type { Transaction } from '../../types/database'
import { useAccounts } from '../accounts/api'
import { categoryLabel, useCategories } from '../categories/api'
import TransactionEditor from '../transactions/TransactionEditor'
import TransactionRow from '../transactions/TransactionRow'
import { invoiceKey, summarizeInvoice, useCardInvoices, useCards, useInvoiceTransactions } from './api'
import { CardForm } from './CardsPage'
import { invoiceClosingDate, invoiceDueDate, invoiceStatus, relevantInvoiceMonth } from './invoice'
import PaymentForm from './PaymentForm'
import { StatusBadge } from './StatusBadge'
import { useDataOwner } from '../sharing/DataOwnerContext'

export default function CardDetailPage() {
  const { readOnly } = useDataOwner()
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const cards = useCards()
  const invoices = useCardInvoices()
  const accounts = useAccounts()
  const categories = useCategories()
  const today = todayIso()

  const card = cards.data?.find((c) => c.id === id)
  const byKey = useMemo(
    () => new Map((invoices.data ?? []).map((i) => [invoiceKey(i.credit_card_id, i.invoice_month), i])),
    [invoices.data],
  )

  const [chosenMonth, setChosenMonth] = useState<string | null>(null)
  const [editingCard, setEditingCard] = useState(false)
  const [paying, setPaying] = useState(false)
  const [editing, setEditing] = useState<Transaction | 'new' | null>(null)

  const totalsOf = (m: string) => summarizeInvoice(byKey.get(invoiceKey(id, m)))
  const month = chosenMonth ?? (card && invoices.data ? relevantInvoiceMonth(card, today, totalsOf) : null)
  const items = useInvoiceTransactions(id, month ?? '')

  if (cards.isSuccess && !card) return <Navigate to="/cartoes" replace />
  if (!card || !month) return <ListSkeleton rows={3} />

  const summary = totalsOf(month)
  const status = invoiceStatus(month, card, summary, today)
  const accountName = new Map((accounts.data ?? []).map((a) => [a.id, a.name]))
  const categoryById = new Map((categories.data ?? []).map((c) => [c.id, c]))

  return (
    <section className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <Link to="/cartoes" className="text-sm font-semibold text-brand-700">
            ← Cartões
          </Link>
          <h1 className="truncate text-2xl font-bold">💳 {card.name}</h1>
        </div>
        {!readOnly && (
          <Button variant="secondary" onClick={() => setEditingCard(true)}>
            Editar
          </Button>
        )}
      </div>

      <div className="flex items-center justify-between rounded-2xl bg-white p-2 shadow-sm ring-1 ring-slate-200">
        <Button variant="ghost" aria-label="Fatura anterior" onClick={() => setChosenMonth(addMonths(month, -1))}>
          ‹
        </Button>
        <button className="font-semibold" onClick={() => setChosenMonth(null)} title="Voltar para a fatura atual">
          Fatura de {formatMonth(month).toLowerCase()}
        </button>
        <Button variant="ghost" aria-label="Próxima fatura" onClick={() => setChosenMonth(addMonths(month, 1))}>
          ›
        </Button>
      </div>

      <Card className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-sm text-slate-600">Total da fatura</p>
            <p className="text-3xl font-bold tabular-nums">{formatCents(summary.total_cents)}</p>
          </div>
          <StatusBadge status={status} />
        </div>
        <dl className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
          <div>
            <dt className="text-xs text-slate-500">Fecha em</dt>
            <dd className="font-semibold">{formatShortDate(invoiceClosingDate(month, card))}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Vence em</dt>
            <dd className="font-semibold">{formatShortDate(invoiceDueDate(month, card))}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Pago</dt>
            <dd className="font-semibold tabular-nums text-emerald-600">{formatCents(summary.paid_cents)}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Falta pagar</dt>
            <dd className={`font-semibold tabular-nums ${summary.remaining_cents > 0 ? 'text-red-600' : ''}`}>
              {formatCents(summary.remaining_cents)}
            </dd>
          </div>
        </dl>
        {!readOnly && (
          <div className="mt-4 flex gap-2">
            <Button className="flex-1" onClick={() => setEditing('new')}>
              + Nova compra
            </Button>
            {summary.remaining_cents > 0 && (
              <Button variant="secondary" className="flex-1" onClick={() => setPaying(true)}>
                Pagar fatura
              </Button>
            )}
          </div>
        )}
      </Card>

      {items.isLoading ? (
        <ListSkeleton />
      ) : items.error ? (
        <Alert tone="error">{dbErrorMessage(items.error)}</Alert>
      ) : (items.data ?? []).length === 0 ? (
        <EmptyState title="Nenhum lançamento nesta fatura" />
      ) : (
        <Card>
          <ul className="divide-y divide-slate-100">
            {(items.data ?? []).map((t) => (
              <TransactionRow
                key={t.id}
                transaction={t}
                category={t.category_id ? categoryById.get(t.category_id) : undefined}
                categoryName={
                  t.category_id && categoryById.get(t.category_id)
                    ? categoryLabel(categoryById.get(t.category_id)!, categories.data ?? [])
                    : undefined
                }
                where={
                  t.kind === 'card_payment'
                    ? `Pagamento · ${accountName.get(t.account_id ?? '') ?? '?'} · ${formatShortDate(t.date)}`
                    : formatShortDate(t.date)
                }
                onClick={() => !readOnly && setEditing(t)}
              />
            ))}
          </ul>
        </Card>
      )}

      {editingCard && (
        <CardForm card={card} onClose={() => setEditingCard(false)} onDeleted={() => navigate('/cartoes')} />
      )}
      {paying && (
        <PaymentForm
          card={card}
          invoiceMonth={month}
          suggestedCents={summary.remaining_cents}
          onClose={() => setPaying(false)}
        />
      )}
      {editing && (
        <TransactionEditor
          transaction={editing === 'new' ? null : editing}
          defaultDate={today}
          defaultCardId={card.id}
          onClose={() => setEditing(null)}
        />
      )}
    </section>
  )
}
