import { ColorDot } from '../../components/ui'
import { firstDayOfMonth, formatShortDate, todayIso } from '../../lib/dates'
import { formatCents } from '../../lib/money'
import type { Category, Transaction } from '../../types/database'

interface Props {
  transaction: Transaction
  category?: Category
  /** Texto da segunda linha: conta, cartão ou "origem → destino" */
  where: string
  /** Nome da categoria com a principal (ex.: "Alimentação › Lanche") */
  categoryName?: string
  onClick: () => void
  /** Quando ausente, o botão de pago/pendente não aparece (ex.: compras no cartão) */
  onTogglePaid?: () => void
}

export default function TransactionRow({
  transaction: t,
  category,
  categoryName,
  where,
  onClick,
  onTogglePaid,
}: Props) {
  // Pendente com data já passada (compras no cartão não vencem uma a uma)
  const overdue = !t.paid && !t.credit_card_id && t.date < todayIso()
  const isCredit = t.kind === 'income'
  const isNeutral = t.kind === 'transfer' || t.kind === 'card_payment'
  const sign = isCredit ? '+' : isNeutral ? '' : '−'
  const tone = isCredit ? 'text-emerald-600' : isNeutral ? 'text-slate-500' : 'text-slate-900'
  const icon = t.kind === 'transfer' ? '⇄' : t.kind === 'card_payment' ? '💳' : category?.icon

  return (
    <li className="flex items-center gap-3 px-4 py-3">
      <button className="flex min-w-0 flex-1 items-center gap-3 text-left" onClick={onClick}>
        <ColorDot color={category?.color ?? '#64748b'} icon={icon} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">
            {t.description}
            {t.recurrence === 'installment' && (
              <span className="ml-1 text-xs font-normal text-slate-500">
                {t.installment_number}/{t.installment_total}
              </span>
            )}
            {t.recurrence === 'fixed' && <span className="ml-1 text-xs font-normal text-slate-500">fixo</span>}
          </p>
          <p className="truncate text-xs text-slate-500">
            {overdue && (
              <span className="font-semibold text-red-600">
                {t.kind === 'income' ? 'Atrasada' : 'Vencida'}
                {/* Dentro do mês o título do dia já mostra a data */}
                {t.date < firstDayOfMonth(todayIso()) && ` ${formatShortDate(t.date).slice(0, 5)}`} ·{' '}
              </span>
            )}
            {category ? `${categoryName ?? category.name} · ` : ''}
            {where}
            {t.paid && t.paid_on && t.paid_on !== t.date && !t.credit_card_id && (
              <>
                {' '}
                · {t.kind === 'income' ? 'recebido' : 'pago'} em {formatShortDate(t.paid_on).slice(0, 5)}
              </>
            )}
          </p>
        </div>
        <span className={`shrink-0 font-semibold tabular-nums ${tone} ${t.paid ? '' : 'opacity-60'}`}>
          {sign} {formatCents(t.amount_cents)}
        </span>
      </button>
      {onTogglePaid ? (
        <button
          onClick={onTogglePaid}
          aria-label={t.paid ? 'Marcar como pendente' : 'Marcar como pago'}
          title={t.paid ? 'Pago' : 'Pendente'}
          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 text-xs ${
            t.paid
              ? 'border-brand-600 bg-brand-600 text-white'
              : overdue
                ? 'border-red-400 text-transparent'
                : 'border-slate-300 text-transparent'
          }`}
        >
          ✓
        </button>
      ) : (
        <span className="w-7 shrink-0" aria-hidden="true" />
      )}
    </li>
  )
}
