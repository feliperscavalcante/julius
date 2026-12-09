import { addMonths } from '../../lib/dates'
import { splitInstallments } from '../../lib/money'
import type { NewTransaction, RecurrenceType } from '../../types/database'

/** Quantos meses à frente um lançamento fixo é gerado. */
export const FIXED_MONTHS_AHEAD = 12

export interface SeriesInput {
  base: Omit<NewTransaction, 'recurrence' | 'recurrence_group_id' | 'installment_number' | 'installment_total'>
  recurrence: RecurrenceType
  /** Número de parcelas (só para 'installment') */
  installments?: number
  /** Gerador de id do grupo; injetável para testes */
  newId?: () => string
}

/**
 * Transforma o que o usuário preencheu no formulário nas linhas que vão
 * para o banco.
 *
 * - none: uma linha.
 * - installment: o valor TOTAL é dividido em N parcelas mensais.
 * - fixed: o mesmo valor se repete por FIXED_MONTHS_AHEAD meses.
 *
 * Só a primeira ocorrência herda o "pago" do formulário; as futuras
 * nascem pendentes. No cartão, todas ficam como pagas: quem é paga é a fatura.
 */
export function buildSeries({ base, recurrence, installments = 1, newId }: SeriesInput): NewTransaction[] {
  if (recurrence === 'none') {
    return [
      { ...base, recurrence: 'none', recurrence_group_id: null, installment_number: null, installment_total: null },
    ]
  }

  const groupId = (newId ?? (() => crypto.randomUUID()))()
  const paidAt = (i: number) => (base.credit_card_id ? true : i === 0 ? base.paid : false)
  const paidOnAt = (i: number) => (paidAt(i) ? (i === 0 ? (base.paid_on ?? base.date) : addMonths(base.date, i)) : null)

  if (recurrence === 'installment') {
    if (!Number.isInteger(installments) || installments < 2 || installments > 120) {
      throw new Error('O parcelamento deve ter entre 2 e 120 parcelas.')
    }
    const amounts = splitInstallments(base.amount_cents, installments)
    return amounts.map((amount, i) => ({
      ...base,
      amount_cents: amount,
      date: addMonths(base.date, i),
      invoice_month: base.invoice_month ? addMonths(base.invoice_month, i) : null,
      paid: paidAt(i),
      paid_on: paidOnAt(i),
      recurrence: 'installment',
      recurrence_group_id: groupId,
      installment_number: i + 1,
      installment_total: installments,
    }))
  }

  return Array.from({ length: FIXED_MONTHS_AHEAD }, (_, i) => ({
    ...base,
    date: addMonths(base.date, i),
    invoice_month: base.invoice_month ? addMonths(base.invoice_month, i) : null,
    paid: paidAt(i),
    paid_on: paidOnAt(i),
    recurrence: 'fixed' as const,
    recurrence_group_id: groupId,
    installment_number: null,
    installment_total: null,
  }))
}
