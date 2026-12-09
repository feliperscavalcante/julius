import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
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
  SelectField,
  TextField,
} from '../../components/ui'
import { formatShortDate, todayIso } from '../../lib/dates'
import { dbErrorMessage } from '../../lib/dbErrors'
import { useFeedback } from '../../components/feedback/FeedbackContext'
import MoneyInput from '../../components/MoneyInput'
import { formatCents } from '../../lib/money'
import type { CreditCard } from '../../types/database'
import { useAccounts } from '../accounts/api'
import {
  invoiceKey,
  summarizeInvoice,
  useCardInvoices,
  useCards,
  useDeleteCard,
  useSaveCard,
  useSetCardArchived,
  usedLimit,
} from './api'
import { invoiceDueDate, invoiceStatus, relevantInvoiceMonth } from './invoice'
import { StatusBadge } from './StatusBadge'
import { cardLimitTotals } from '../dashboard/metrics'
import { useDataOwner } from '../sharing/DataOwnerContext'

export default function CardsPage() {
  const { readOnly } = useDataOwner()
  const cards = useCards()
  const invoices = useCardInvoices()
  const navigate = useNavigate()
  const [creating, setCreating] = useState(false)
  const [showArchived, setShowArchived] = useState(false)

  const today = todayIso()
  const byKey = new Map((invoices.data ?? []).map((i) => [invoiceKey(i.credit_card_id, i.invoice_month), i]))
  const active = (cards.data ?? []).filter((c) => !c.archived)
  const limits = cardLimitTotals(
    active.map((c) => ({ limit_cents: c.limit_cents, used_cents: usedLimit(c.id, invoices.data ?? []) })),
  )
  const archived = (cards.data ?? []).filter((c) => c.archived)

  return (
    <section>
      <PageHeader
        title="Cartões"
        action={!readOnly && <Button onClick={() => setCreating(true)}>+ Novo cartão</Button>}
      />

      {cards.isLoading ? (
        <ListSkeleton />
      ) : cards.error ? (
        <Alert tone="error">{dbErrorMessage(cards.error)}</Alert>
      ) : active.length === 0 && archived.length === 0 ? (
        <EmptyState
          title="Nenhum cartão ainda"
          description="Cadastre seus cartões com o dia de fechamento e de vencimento da fatura."
          action={!readOnly && <Button onClick={() => setCreating(true)}>Cadastrar cartão</Button>}
        />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {limits.limit_cents > 0 && active.length > 1 && (
            <Card className="p-4 sm:col-span-2">
              <dl className="grid grid-cols-3 gap-3">
                <div className="min-w-0">
                  <dt className="text-xs text-slate-500">Limite total</dt>
                  <dd className="truncate text-sm font-bold tabular-nums">{formatCents(limits.limit_cents)}</dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-xs text-slate-500">Usado</dt>
                  <dd className="truncate text-sm font-bold tabular-nums">{formatCents(limits.used_cents)}</dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-xs text-slate-500">Disponível</dt>
                  <dd className="truncate text-sm font-bold text-emerald-600 tabular-nums">
                    {formatCents(limits.available_cents)}
                  </dd>
                </div>
              </dl>
            </Card>
          )}
          {[...active, ...(showArchived ? archived : [])].map((card) => {
            const totalsOf = (m: string) => summarizeInvoice(byKey.get(invoiceKey(card.id, m)))
            const month = relevantInvoiceMonth(card, today, totalsOf)
            const summary = totalsOf(month)
            const status = invoiceStatus(month, card, summary, today)
            const used = usedLimit(card.id, invoices.data ?? [])
            const pct = card.limit_cents > 0 ? Math.min(100, Math.max(0, (used / card.limit_cents) * 100)) : 0
            return (
              <button
                key={card.id}
                onClick={() => navigate(`/cartoes/${card.id}`)}
                className={`text-left ${card.archived ? 'opacity-60' : ''}`}
              >
                <Card className="p-4 transition hover:ring-brand-500">
                  <div className="flex items-center gap-3">
                    <ColorDot color={card.color} icon="💳" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{card.name}</p>
                      <p className="text-xs text-slate-500">
                        Fecha dia {card.closing_day} · vence dia {card.due_day}
                        {card.archived && ' · arquivado'}
                      </p>
                    </div>
                    <StatusBadge status={status} />
                  </div>
                  <div className="mt-4 flex items-end justify-between">
                    <div>
                      <p className="text-xs text-slate-500">
                        {status === 'closed' || status === 'overdue' ? 'Falta pagar' : 'Fatura atual'}
                      </p>
                      <p className="text-xl font-bold tabular-nums">
                        {formatCents(
                          status === 'closed' || status === 'overdue' ? summary.remaining_cents : summary.total_cents,
                        )}
                      </p>
                    </div>
                    <p className="text-xs text-slate-500">vence {formatShortDate(invoiceDueDate(month, card))}</p>
                  </div>
                  {card.limit_cents > 0 && (
                    <div className="mt-3">
                      <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                        <div
                          className={`h-full rounded-full ${pct > 90 ? 'bg-red-500' : 'bg-brand-600'}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        Disponível {formatCents(card.limit_cents - used)} de {formatCents(card.limit_cents)}
                      </p>
                    </div>
                  )}
                </Card>
              </button>
            )
          })}
        </div>
      )}

      {archived.length > 0 && (
        <Button variant="ghost" className="mt-2" onClick={() => setShowArchived((v) => !v)}>
          {showArchived ? 'Ocultar' : 'Mostrar'} arquivados ({archived.length})
        </Button>
      )}

      {creating && <CardForm card={null} onClose={() => setCreating(false)} />}
    </section>
  )
}

export function CardForm({
  card,
  onClose,
  onDeleted,
}: {
  card: CreditCard | null
  onClose: () => void
  onDeleted?: () => void
}) {
  const accounts = useAccounts()
  const save = useSaveCard()
  const setArchived = useSetCardArchived()
  const remove = useDeleteCard()
  const { toast, confirm } = useFeedback()

  const [name, setName] = useState(card?.name ?? '')
  const [limit, setLimit] = useState<number | null>(card?.limit_cents ?? null)
  const [closingDay, setClosingDay] = useState(String(card?.closing_day ?? ''))
  const [dueDay, setDueDay] = useState(String(card?.due_day ?? ''))
  const [paymentAccountId, setPaymentAccountId] = useState(card?.payment_account_id ?? '')
  const [color, setColor] = useState(card?.color ?? '#8b5cf6')
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    const limitCents = limit ?? 0
    const closing = Number(closingDay)
    const due = Number(dueDay)
    if (!Number.isInteger(closing) || closing < 1 || closing > 31)
      return setError('Dia de fechamento deve ser de 1 a 31.')
    if (!Number.isInteger(due) || due < 1 || due > 31) return setError('Dia de vencimento deve ser de 1 a 31.')
    try {
      await save.mutateAsync({
        id: card?.id,
        name: name.trim(),
        limit_cents: limitCents,
        closing_day: closing,
        due_day: due,
        payment_account_id: paymentAccountId || null,
        color,
      })
      onClose()
      toast(card ? 'Cartão atualizado' : 'Cartão criado')
    } catch (err) {
      setError(dbErrorMessage(err))
    }
  }

  async function handleArchive() {
    if (!card) return
    try {
      await setArchived.mutateAsync({ id: card.id, archived: !card.archived })
      onClose()
      toast(card.archived ? 'Cartão desarquivado' : 'Cartão arquivado')
    } catch (err) {
      setError(dbErrorMessage(err))
    }
  }

  async function handleDelete() {
    if (!card) return
    const ok = await confirm({
      title: `Excluir o cartão "${card.name}"?`,
      message: 'Só é possível excluir cartões sem compras. Para manter o histórico, prefira arquivar.',
      confirmLabel: 'Excluir',
      tone: 'danger',
    })
    if (!ok) return
    try {
      await remove.mutateAsync(card.id)
      onDeleted?.()
      onClose()
      toast('Cartão excluído')
    } catch (err) {
      setError(dbErrorMessage(err))
    }
  }

  return (
    <Modal
      open
      title={card ? 'Editar cartão' : 'Novo cartão'}
      onClose={onClose}
      footer={
        <Button type="submit" form="card-form" className="w-full" disabled={save.isPending}>
          {save.isPending ? 'Salvando...' : 'Salvar'}
        </Button>
      }
    >
      <form id="card-form" onSubmit={handleSubmit} className="flex flex-col gap-4">
        <TextField
          id="card-name"
          label="Nome"
          required
          maxLength={60}
          placeholder="Ex.: Nubank"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <MoneyInput id="card-limit" label="Limite" value={limit} onChange={setLimit} />
        <div className="grid grid-cols-2 gap-3">
          <TextField
            id="card-closing"
            label="Dia do fechamento"
            type="number"
            inputMode="numeric"
            min={1}
            max={31}
            required
            value={closingDay}
            onChange={(e) => setClosingDay(e.target.value)}
          />
          <TextField
            id="card-due"
            label="Dia do vencimento"
            type="number"
            inputMode="numeric"
            min={1}
            max={31}
            required
            value={dueDay}
            onChange={(e) => setDueDay(e.target.value)}
          />
        </div>
        <p className="-mt-2 text-xs text-slate-500">
          Compras feitas no dia do fechamento ou depois entram na fatura seguinte.
        </p>
        <SelectField
          id="card-account"
          label="Conta que paga a fatura (padrão)"
          value={paymentAccountId}
          onChange={(e) => setPaymentAccountId(e.target.value)}
        >
          <option value="">Escolher na hora</option>
          {(accounts.data ?? [])
            .filter((a) => !a.archived || a.id === card?.payment_account_id)
            .map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
        </SelectField>
        <ColorPicker value={color} onChange={setColor} />

        {error && <Alert tone="error">{error}</Alert>}

        {card && (
          <div className="flex gap-2">
            <Button type="button" variant="secondary" className="flex-1" onClick={handleArchive}>
              {card.archived ? 'Desarquivar' : 'Arquivar'}
            </Button>
            <Button type="button" variant="secondary" className="flex-1 text-red-600" onClick={handleDelete}>
              Excluir
            </Button>
          </div>
        )}
      </form>
    </Modal>
  )
}
