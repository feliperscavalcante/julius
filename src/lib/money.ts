/**
 * Valores monetários são sempre guardados em centavos (inteiros).
 * Isso evita erros de arredondamento do ponto flutuante,
 * como 0.1 + 0.2 = 0.30000000000000004.
 */

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

/** Quando true, os valores exibidos viram "R$ •••••" (preferência "Ocultar valores"). */
let moneyHidden = false
export function isMoneyHidden(): boolean {
  return moneyHidden
}

export function setMoneyHidden(hidden: boolean) {
  moneyHidden = hidden
}

/** 12345 -> "R$ 123,45" (ou "R$ •••••" com os valores ocultos) */
export function formatCents(cents: number): string {
  if (moneyHidden) return 'R$ •••••'
  return brl.format(cents / 100)
}

/**
 * Converte o texto digitado pelo usuário em centavos.
 * Aceita "1.234,56", "1234,56", "1234.56", "R$ 10" e "-5,5".
 * Retorna null quando o texto não é um valor válido.
 */
export function parseToCents(input: string): number | null {
  let text = input.replace(/R\$|\s/g, '').trim()
  if (!text) return null

  const negative = text.startsWith('-')
  if (negative) text = text.slice(1)

  const lastComma = text.lastIndexOf(',')
  const lastDot = text.lastIndexOf('.')

  if (lastComma > lastDot) {
    // Formato brasileiro: ponto é milhar, vírgula é decimal.
    text = text.replace(/\./g, '').replace(',', '.')
  } else if (lastDot > lastComma && lastComma !== -1) {
    // Formato americano: vírgula é milhar, ponto é decimal.
    text = text.replace(/,/g, '')
  } else if (lastDot !== -1 && /\.\d{3}$/.test(text) && text.split('.').length > 1) {
    // "1.234" sem decimais: ponto como separador de milhar.
    const parts = text.split('.')
    if (parts.slice(1).every((p) => p.length === 3)) text = parts.join('')
  }

  if (!/^\d+(\.\d{1,2})?$/.test(text)) return null

  const [whole, fraction = ''] = text.split('.')
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, '0'))
  return negative ? -cents : cents
}

/**
 * Divide um valor em N parcelas inteiras em centavos.
 * A diferença do arredondamento vai para a primeira parcela,
 * como fazem as operadoras de cartão. Ex.: 10000 em 3 -> [3334, 3333, 3333].
 */
export function splitInstallments(totalCents: number, count: number): number[] {
  if (!Number.isInteger(totalCents)) throw new Error('Valor deve estar em centavos inteiros')
  if (!Number.isInteger(count) || count < 1) throw new Error('Número de parcelas inválido')

  const base = Math.trunc(totalCents / count)
  const remainder = totalCents - base * count
  return Array.from({ length: count }, (_, i) => (i === 0 ? base + remainder : base))
}

/** 123456 -> "1.234,56" (para preencher campos de edição) */
export function centsToInput(cents: number): string {
  return (cents / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

/** Máximo aceito nos campos de valor: R$ 99.999.999.999,99 */
const MAX_DIGITS = 13

/**
 * Máscara de moeda "estilo app de banco": os dígitos entram pela direita.
 * "1" -> 1 centavo, "15" -> 15 centavos, "1500" -> R$ 15,00.
 * Ignora tudo o que não for dígito. Retorna null quando não há dígitos.
 */
export function digitsToCents(text: string): number | null {
  const digits = text.replace(/\D/g, '').replace(/^0+(?=\d)/, '')
  if (!digits) return null
  return Number(digits.slice(-MAX_DIGITS))
}
