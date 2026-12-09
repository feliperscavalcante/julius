import { describe, expect, it } from 'vitest'
import { suggestDescriptions, type HistoryItem } from './suggestions'

const h = (description: string, category_id: string | null, kind: HistoryItem['kind'] = 'expense'): HistoryItem => ({
  description,
  category_id,
  kind,
  date: '2026-12-01',
})

// Mais recente primeiro, como vem do banco
const history = [
  h('Padaria São João', 'alimentacao'),
  h('Mercado Pão de Açúcar', 'mercado'),
  h('padaria são joão', 'mercado'),
  h('Padaria São João', 'outros'),
  h('Pão na chapa', 'alimentacao'),
  h('Salário', 'salario', 'income'),
]

describe('suggestDescriptions', () => {
  it('ignora acentos e caixa, sem repetir descrições', () => {
    const s = suggestDescriptions(history, 'padaria', 'expense')
    expect(s).toHaveLength(1)
    expect(s[0]).toMatchObject({ description: 'Padaria São João', uses: 3 })
  })

  it('usa a categoria do lançamento mais recente', () => {
    expect(suggestDescriptions(history, 'padaria', 'expense')[0].category_id).toBe('alimentacao')
  })

  it('quem começa com o texto vem antes de quem só contém', () => {
    const s = suggestDescriptions(history, 'pao', 'expense').map((x) => x.description)
    expect(s).toEqual(['Pão na chapa', 'Mercado Pão de Açúcar'])
  })

  it('respeita o tipo e pede pelo menos 2 letras', () => {
    expect(suggestDescriptions(history, 'sal', 'expense')).toEqual([])
    expect(suggestDescriptions(history, 'sal', 'income')).toHaveLength(1)
    expect(suggestDescriptions(history, 'p', 'expense')).toEqual([])
  })

  it('não sugere o que já está escrito igual', () => {
    expect(suggestDescriptions(history, 'Pão na chapa', 'expense')).toEqual([])
  })
})
