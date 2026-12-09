import { describe, expect, it } from 'vitest'
import { DASHBOARD_BLOCKS, resolveLayout, toLayout } from './layout'

describe('resolveLayout', () => {
  it('sem preferência usa a ordem padrão, tudo visível', () => {
    const r = resolveLayout(null)
    expect(r.map((b) => b.id)).toEqual(DASHBOARD_BLOCKS.map((b) => b.id))
    expect(r.every((b) => b.visible)).toBe(true)
  })
  it('respeita ordem e ocultos, ignora desconhecidos e acrescenta novos', () => {
    const r = resolveLayout({ order: ['historico', 'xyz', 'contas'], hidden: ['contas'] })
    expect(r[0]).toMatchObject({ id: 'historico', visible: true })
    expect(r[1]).toMatchObject({ id: 'contas', visible: false })
    expect(r).toHaveLength(DASHBOARD_BLOCKS.length)
  })
  it('dados inválidos não quebram', () => {
    expect(resolveLayout({ order: 'x' as unknown as string[] })).toHaveLength(DASHBOARD_BLOCKS.length)
  })
})

describe('toLayout', () => {
  it('guarda ordem e ocultos', () => {
    const r = resolveLayout({ order: ['historico'], hidden: ['mes'] })
    const l = toLayout(r)
    expect(l.order[0]).toBe('historico')
    expect(l.hidden).toEqual(['mes'])
  })
})
