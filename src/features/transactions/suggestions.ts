import type { TransactionKind } from '../../types/database'

export interface HistoryItem {
  description: string
  kind: TransactionKind
  category_id: string | null
  date: string
}

export interface Suggestion {
  description: string
  category_id: string | null
  uses: number
}

/** Remove acentos e caixa, para "padaria" achar "Padaria São João". */
function normalize(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()
}

/**
 * Sugestões de descrição a partir do histórico (mais recente primeiro).
 * Cada descrição aparece uma vez, com a categoria usada da última vez.
 * Ordem: começa com o texto digitado > contém o texto; depois, mais usadas.
 */
export function suggestDescriptions(
  history: HistoryItem[],
  text: string,
  kind: TransactionKind,
  limit = 5,
): Suggestion[] {
  const query = normalize(text)
  if (query.length < 2) return []

  const unique = new Map<string, Suggestion & { starts: boolean }>()
  for (const item of history) {
    if (item.kind !== kind) continue
    const key = normalize(item.description)
    if (!key.includes(query)) continue
    const existing = unique.get(key)
    if (existing) existing.uses++
    else
      unique.set(key, {
        description: item.description,
        category_id: item.category_id,
        uses: 1,
        starts: key.startsWith(query),
      })
  }

  return [...unique.values()]
    .filter((s) => normalize(s.description) !== query)
    .sort((a, b) => Number(b.starts) - Number(a.starts) || b.uses - a.uses)
    .slice(0, limit)
    .map(({ description, category_id, uses }) => ({ description, category_id, uses }))
}
