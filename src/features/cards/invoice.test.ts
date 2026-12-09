import { describe, expect, it } from 'vitest'
import { addMonths } from '../../lib/dates'
import { invoiceClosingDate, invoiceDueDate, invoiceMonthFor, invoiceStatus, relevantInvoiceMonth } from './invoice'

// Fecha dia 3, vence dia 10 (vencimento no mesmo mês do fechamento)
const nubank = { closing_day: 3, due_day: 10 }
// Fecha dia 25, vence dia 5 (vencimento no mês seguinte ao fechamento)
const itau = { closing_day: 25, due_day: 5 }
// Fecha dia 31 (testa meses curtos)
const fim = { closing_day: 31, due_day: 8 }

describe('invoiceMonthFor', () => {
  it.each([
    // [compra, cartão, fatura]
    ['2026-12-02', nubank, '2026-12-01'], // antes do fechamento: fecha 03/12, vence 10/12
    ['2026-12-03', nubank, '2027-01-01'], // no dia do fechamento: vai para a próxima
    ['2026-12-20', nubank, '2027-01-01'],
    ['2026-12-31', nubank, '2027-01-01'],
    ['2026-12-24', itau, '2027-01-01'], // fecha 25/12, vence 05/01
    ['2026-12-25', itau, '2027-02-01'], // fecha 25/01, vence 05/02
    ['2026-12-01', itau, '2027-01-01'],
    ['2027-02-27', fim, '2027-03-01'], // fevereiro fecha dia 28, vence 08/03
    ['2027-02-28', fim, '2027-04-01'], // no fechamento de fevereiro: vai para a de março (vence 08/04)
    ['2027-01-30', fim, '2027-02-01'],
  ])('compra em %s -> fatura %s', (date, card, expected) => {
    expect(invoiceMonthFor(date, card)).toBe(expected)
  })
})

describe('datas da fatura', () => {
  it('cartão que vence no mesmo mês', () => {
    expect(invoiceClosingDate('2027-01-01', nubank)).toBe('2027-01-03')
    expect(invoiceDueDate('2027-01-01', nubank)).toBe('2027-01-10')
  })

  it('cartão que vence no mês seguinte', () => {
    expect(invoiceClosingDate('2027-01-01', itau)).toBe('2026-12-25')
    expect(invoiceDueDate('2027-01-01', itau)).toBe('2027-01-05')
  })

  it('fechamento no dia 31 em fevereiro', () => {
    expect(invoiceClosingDate('2027-03-01', fim)).toBe('2027-02-28')
  })

  it('a compra sempre cai numa fatura que fecha depois dela', () => {
    for (const card of [nubank, itau, fim]) {
      for (let d = 1; d <= 28; d++) {
        const date = `2027-02-${String(d).padStart(2, '0')}`
        const invoice = invoiceMonthFor(date, card)
        const closing = invoiceClosingDate(invoice, card)
        expect(closing > date).toBe(true)
        // e é a PRIMEIRA fatura que fecha depois da compra
        const previousClosing = invoiceClosingDate(addMonths(invoice, -1), card)
        expect(previousClosing <= date).toBe(true)
      }
    }
  })
})

describe('invoiceStatus', () => {
  const totals = { total_cents: 100000, paid_cents: 0 }

  it('aberta, fechada, vencida e paga', () => {
    expect(invoiceStatus('2027-01-01', nubank, totals, '2026-12-20')).toBe('open')
    expect(invoiceStatus('2027-01-01', nubank, totals, '2027-01-03')).toBe('closed')
    expect(invoiceStatus('2027-01-01', nubank, totals, '2027-01-10')).toBe('closed')
    expect(invoiceStatus('2027-01-01', nubank, totals, '2027-01-11')).toBe('overdue')
    expect(invoiceStatus('2027-01-01', nubank, { total_cents: 100000, paid_cents: 100000 }, '2027-01-11')).toBe('paid')
  })

  it('futura e vazia', () => {
    expect(invoiceStatus('2027-03-01', nubank, totals, '2026-12-20')).toBe('future')
    expect(invoiceStatus('2027-03-01', nubank, { total_cents: 0, paid_cents: 0 }, '2026-12-20')).toBe('empty')
  })

  it('pagamento parcial continua devendo', () => {
    expect(invoiceStatus('2027-01-01', nubank, { total_cents: 100000, paid_cents: 40000 }, '2027-01-11')).toBe(
      'overdue',
    )
  })
})

describe('relevantInvoiceMonth', () => {
  const unpaid = { total_cents: 5000, paid_cents: 0 }
  const paid = { total_cents: 5000, paid_cents: 5000 }

  it('mostra a fatura fechada e não paga antes da aberta', () => {
    // Hoje 05/01: fatura de janeiro (fechou 03/01, vence 10/01) ainda não paga
    expect(relevantInvoiceMonth(nubank, '2027-01-05', () => unpaid)).toBe('2027-01-01')
  })

  it('depois de paga, mostra a fatura aberta', () => {
    expect(relevantInvoiceMonth(nubank, '2027-01-05', (m) => (m === '2027-01-01' ? paid : unpaid))).toBe('2027-02-01')
  })
})
