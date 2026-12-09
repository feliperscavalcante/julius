/** Blocos do resumo que a pessoa pode mostrar, ocultar e reordenar. */
export const DASHBOARD_BLOCKS = [
  { id: 'pendencias', label: 'Aviso de pendências' },
  { id: 'mes', label: 'Receitas, despesas e economia' },
  { id: 'contas', label: 'Contas' },
  { id: 'vencimentos', label: 'Próximos vencimentos' },
  { id: 'faturas', label: 'Faturas e limites dos cartões' },
  { id: 'tipos', label: 'Fixas, parceladas e avulsas' },
  { id: 'orcamentos', label: 'Orçamentos' },
  { id: 'ultimas', label: 'Últimas despesas' },
  { id: 'objetivos', label: 'Objetivos' },
  { id: 'categorias', label: 'Despesas por categoria' },
  { id: 'historico', label: 'Histórico de 6 meses' },
] as const

export type DashboardBlockId = (typeof DASHBOARD_BLOCKS)[number]['id']

export interface DashboardLayout {
  order: string[]
  hidden: string[]
}

export const DEFAULT_LAYOUT: DashboardLayout = { order: DASHBOARD_BLOCKS.map((b) => b.id), hidden: [] }

export interface ResolvedBlock {
  id: DashboardBlockId
  label: string
  visible: boolean
}

/**
 * Junta a preferência salva com os blocos existentes:
 * ignora ids desconhecidos e acrescenta no fim os blocos novos (visíveis).
 */
export function resolveLayout(saved: Partial<DashboardLayout> | null | undefined): ResolvedBlock[] {
  const known = new Map(DASHBOARD_BLOCKS.map((b) => [b.id as string, b]))
  const order = Array.isArray(saved?.order) ? saved.order : []
  const hidden = new Set(Array.isArray(saved?.hidden) ? saved.hidden : [])
  const ids = [...new Set([...order.filter((id) => known.has(id)), ...DASHBOARD_BLOCKS.map((b) => b.id)])]
  return ids.map((id) => {
    const b = known.get(id)!
    return { id: b.id, label: b.label, visible: !hidden.has(id) }
  })
}

export function toLayout(blocks: ResolvedBlock[]): DashboardLayout {
  return { order: blocks.map((b) => b.id), hidden: blocks.filter((b) => !b.visible).map((b) => b.id) }
}

/** Move o bloco `index` uma posição para cima (-1) ou para baixo (+1). */
export function moveBlock(blocks: ResolvedBlock[], index: number, delta: -1 | 1): ResolvedBlock[] {
  const target = index + delta
  if (target < 0 || target >= blocks.length) return blocks
  const next = [...blocks]
  ;[next[index], next[target]] = [next[target], next[index]]
  return next
}
