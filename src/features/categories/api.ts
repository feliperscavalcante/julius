import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { throwIfError } from '../../lib/dbErrors'
import { supabase } from '../../lib/supabase'
import type { Category } from '../../types/database'
import { useAuth } from '../auth/AuthContext'

export type CategoryInput = Pick<Category, 'name' | 'kind' | 'color' | 'icon' | 'parent_id'> & { id?: string }

export function useCategories() {
  const { user } = useAuth()
  return useQuery({
    queryKey: ['categories', user?.id],
    enabled: !!user,
    queryFn: async () =>
      throwIfError(
        await supabase
          .from('categories')
          .select('*')
          .eq('user_id', user!.id)
          .order('sort_order')
          .order('name'),
      ) as Category[],
  })
}

export function useSaveCategory() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, ...fields }: CategoryInput) => {
      if (id) throwIfError(await supabase.from('categories').update(fields).eq('id', id))
      else throwIfError(await supabase.from('categories').insert(fields))
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['categories'] }),
  })
}

export function useSetCategoryArchived() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, archived }: { id: string; archived: boolean }) =>
      throwIfError(await supabase.from('categories').update({ archived }).eq('id', id)),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['categories'] }),
  })
}

export function useDeleteCategory() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => throwIfError(await supabase.from('categories').delete().eq('id', id)),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['categories'] }),
  })
}

/** Nome para exibição: "Moradia › Aluguel" para subcategorias. */
export function categoryLabel(category: Category, all: Category[]): string {
  if (!category.parent_id) return category.name
  const parent = all.find((c) => c.id === category.parent_id)
  return parent ? `${parent.name} › ${category.name}` : category.name
}
