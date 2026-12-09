import type { Transaction } from '../../types/database'
import { useCards } from '../cards/api'
import PaymentForm from '../cards/PaymentForm'
import type { TxMode } from './modes'
import TransactionForm from './TransactionForm'

interface Props {
  transaction: Transaction | null
  defaultDate: string
  defaultCardId?: string
  /** Tipo escolhido no botão "+" */
  defaultMode?: TxMode
  onClose: () => void
}

/** Abre o formulário certo: pagamento de fatura ou lançamento comum. */
export default function TransactionEditor({ transaction, defaultDate, defaultCardId, defaultMode, onClose }: Props) {
  const cards = useCards()

  if (transaction?.kind === 'card_payment') {
    const card = cards.data?.find((c) => c.id === transaction.credit_card_id)
    if (!card) return null
    return <PaymentForm card={card} invoiceMonth={transaction.invoice_month!} payment={transaction} onClose={onClose} />
  }

  return (
    <TransactionForm
      transaction={transaction}
      defaultDate={defaultDate}
      defaultCardId={defaultCardId}
      defaultMode={defaultMode}
      onClose={onClose}
    />
  )
}
