import { useCallback, useMemo, useState, type ReactNode } from 'react'
import { useAuth } from '../auth/AuthContext'
import { DataOwnerContext, type DataOwner } from './DataOwnerContext'

/**
 * Define de quem são os dados exibidos no app.
 * Por padrão, os do próprio usuário. Ao abrir os dados que outra pessoa
 * compartilhou, todas as telas passam a mostrar os dela, só para leitura.
 * As políticas RLS do banco garantem a leitura apenas; a interface só
 * esconde os botões de alteração.
 */
export function DataOwnerProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const [viewing, setViewing] = useState<{ id: string; name: string } | null>(null)

  const viewAs = useCallback((id: string, name: string) => setViewing({ id, name }), [])
  const stopViewing = useCallback(() => setViewing(null), [])

  const value = useMemo<DataOwner>(() => {
    const other = viewing && viewing.id !== user?.id ? viewing : null
    return {
      ownerId: other?.id ?? user?.id ?? null,
      readOnly: !!other,
      ownerName: other?.name ?? null,
      viewAs,
      stopViewing,
    }
  }, [viewing, user?.id, viewAs, stopViewing])

  return <DataOwnerContext.Provider value={value}>{children}</DataOwnerContext.Provider>
}
