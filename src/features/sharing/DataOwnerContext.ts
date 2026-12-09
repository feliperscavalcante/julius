import { createContext, useContext } from 'react'

export interface DataOwner {
  /** De quem são os dados exibidos: o próprio usuário ou quem compartilhou com ele */
  ownerId: string | null
  /** true quando estou vendo os dados de outra pessoa (nunca posso alterar) */
  readOnly: boolean
  /** Nome de quem compartilhou, quando readOnly */
  ownerName: string | null
  viewAs: (ownerId: string, ownerName: string) => void
  stopViewing: () => void
}

export const DataOwnerContext = createContext<DataOwner | null>(null)

export function useDataOwner(): DataOwner {
  const ctx = useContext(DataOwnerContext)
  if (!ctx) throw new Error('useDataOwner deve ser usado dentro de <DataOwnerProvider>')
  return ctx
}

/** Atalho para as consultas: id do dono dos dados exibidos. */
export function useOwnerId(): string | null {
  return useDataOwner().ownerId
}
