import { describe, expect, it } from 'vitest'
import { centsToInput, digitsToCents, formatCents, parseToCents, setMoneyHidden, splitInstallments } from './money'

describe('formatCents', () => {
  it('formata em reais', () => {
    expect(formatCents(123456).replace(/\s/g, ' ')).toBe('R$ 1.234,56')
  })
})

describe('parseToCents', () => {
  it.each([
    ['1.234,56', 123456],
    ['1234,56', 123456],
    ['1234.56', 123456],
    ['1,234.56', 123456],
    ['R$ 10', 1000],
    ['10,5', 1050],
    ['-5,5', -550],
    ['1.234', 123400],
    ['0,01', 1],
  ])('%s -> %i', (input, expected) => {
    expect(parseToCents(input)).toBe(expected)
  })

  it.each(['', 'abc', '1,234,5', '10,999'])('rejeita "%s"', (input) => {
    expect(parseToCents(input)).toBeNull()
  })
})

describe('splitInstallments', () => {
  it('distribui o resto na primeira parcela', () => {
    expect(splitInstallments(10000, 3)).toEqual([3334, 3333, 3333])
  })

  it('a soma das parcelas é sempre o total', () => {
    for (const total of [1, 99, 10001, 123457]) {
      for (const n of [1, 2, 3, 7, 12]) {
        expect(splitInstallments(total, n).reduce((a, b) => a + b, 0)).toBe(total)
      }
    }
  })

  it('rejeita parcelas inválidas', () => {
    expect(() => splitInstallments(100, 0)).toThrow()
  })
})

describe('centsToInput', () => {
  it('ida e volta sem perder centavos', () => {
    for (const c of [0, 1, 99, 123456, -550, 100000000]) {
      expect(parseToCents(centsToInput(c))).toBe(c)
    }
  })
})

describe('digitsToCents', () => {
  it.each([
    ['1', 1],
    ['15', 15],
    ['1500', 1500],
    ['0,001', 1],
    ['1.234,56', 123456],
    ['12.345,678', 12345678],
    ['R$ 9', 9],
    ['000', 0],
  ])('"%s" -> %i', (input, expected) => {
    expect(digitsToCents(input)).toBe(expected)
  })

  it('sem dígitos vira null', () => {
    expect(digitsToCents('')).toBeNull()
    expect(digitsToCents('abc')).toBeNull()
  })
})

describe('ocultar valores', () => {
  it('troca o valor por bolinhas e volta ao normal', () => {
    setMoneyHidden(true)
    expect(formatCents(123456)).toBe('R$ •••••')
    expect(centsToInput(123456)).toBe('1.234,56') // campos de edição continuam com o valor
    setMoneyHidden(false)
    expect(formatCents(123456).replace(/\s/g, ' ')).toBe('R$ 1.234,56')
  })
})
