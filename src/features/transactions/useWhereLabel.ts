import { useMemo } from 'react'
import { formatMonth } from '../../lib/dates'
import type { Transaction } from '../../types/database'
import { useAccounts } from '../accounts/api'
import { useCards } from '../cards/api'

/** Texto da segunda linha de um lançamento: conta, cartão ou "origem → destino". */
export function useWhereLabel(): (t: Transaction) => string {
  const accounts = useAccounts()
  const cards = useCards()
  return useMemo(() => {
    const accountName = new Map((accounts.data ?? []).map((a) => [a.id, a.name]))
    const cardName = new Map((cards.data ?? []).map((c) => [c.id, c.name]))
    const acc = (id: string | null) => accountName.get(id ?? '') ?? '?'
    return (t: Transaction) => {
      if (t.kind === 'transfer') return `${acc(t.account_id)} → ${acc(t.transfer_account_id)}`
      if (t.kind === 'card_payment') return `${acc(t.account_id)} → 💳 ${cardName.get(t.credit_card_id ?? '') ?? '?'}`
      if (t.credit_card_id) {
        const name = cardName.get(t.credit_card_id) ?? '?'
        return `💳 ${name}${t.invoice_month ? ` · fatura ${formatMonth(t.invoice_month).toLowerCase()}` : ''}`
      }
      return acc(t.account_id)
    }
  }, [accounts.data, cards.data])
}
