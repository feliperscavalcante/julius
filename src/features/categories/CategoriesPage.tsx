import { useState, type FormEvent } from 'react'
import {
  Alert,
  Button,
  Card,
  ColorDot,
  ColorPicker,
  EmptyState,
  ListSkeleton,
  Modal,
  PageHeader,
  SegmentedControl,
  SelectField,
  TextField,
} from '../../components/ui'
import { useFeedback } from '../../components/feedback/FeedbackContext'
import { dbErrorMessage } from '../../lib/dbErrors'
import type { Category, CategoryKind } from '../../types/database'
import { useCategories, useDeleteCategory, useSaveCategory, useSetCategoryArchived } from './api'
import { useDataOwner } from '../sharing/DataOwnerContext'

const KIND_OPTIONS: { value: CategoryKind; label: string }[] = [
  { value: 'expense', label: 'Despesas' },
  { value: 'income', label: 'Receitas' },
]

export default function CategoriesPage() {
  const { readOnly } = useDataOwner()
  const categories = useCategories()
  const [kind, setKind] = useState<CategoryKind>('expense')
  const [editing, setEditing] = useState<Category | 'new' | null>(null)
  const [showArchived, setShowArchived] = useState(false)

  const all = categories.data ?? []
  const ofKind = all.filter((c) => c.kind === kind && (showArchived || !c.archived))
  const parents = ofKind.filter((c) => !c.parent_id)
  const childrenOf = (id: string) => ofKind.filter((c) => c.parent_id === id)
  const archivedCount = all.filter((c) => c.kind === kind && c.archived).length

  return (
    <section>
      <PageHeader title="Categorias" action={!readOnly && <Button onClick={() => setEditing('new')}>+ Nova</Button>} />

      <div className="mb-4">
        <SegmentedControl label="Tipo de categoria" value={kind} options={KIND_OPTIONS} onChange={setKind} />
      </div>

      {categories.isLoading ? (
        <ListSkeleton />
      ) : categories.error ? (
        <Alert tone="error">{dbErrorMessage(categories.error)}</Alert>
      ) : parents.length === 0 ? (
        <EmptyState
          title="Nenhuma categoria"
          action={!readOnly && <Button onClick={() => setEditing('new')}>Criar categoria</Button>}
        />
      ) : (
        <Card>
          <ul className="divide-y divide-slate-100">
            {parents.map((p) => (
              <li key={p.id}>
                <CategoryRow category={p} onClick={() => !readOnly && setEditing(p)} />
                {childrenOf(p.id).length > 0 && (
                  <ul className="border-t border-slate-50 bg-slate-50/50">
                    {childrenOf(p.id).map((c) => (
                      <li key={c.id} className="pl-8">
                        <CategoryRow category={c} onClick={() => !readOnly && setEditing(c)} />
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}

      {archivedCount > 0 && (
        <Button variant="ghost" className="mt-2" onClick={() => setShowArchived((v) => !v)}>
          {showArchived ? 'Ocultar' : 'Mostrar'} arquivadas ({archivedCount})
        </Button>
      )}

      {editing && (
        <CategoryForm
          category={editing === 'new' ? null : editing}
          defaultKind={kind}
          all={all}
          onClose={() => setEditing(null)}
        />
      )}
    </section>
  )
}

function CategoryRow({ category, onClick }: { category: Category; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className={`flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-slate-50 ${category.archived ? 'opacity-50' : ''}`}
    >
      <ColorDot color={category.color} icon={category.icon} />
      <span className="flex-1 font-medium">{category.name}</span>
      {category.archived && <span className="text-xs text-slate-500">arquivada</span>}
    </button>
  )
}

function CategoryForm({
  category,
  defaultKind,
  all,
  onClose,
}: {
  category: Category | null
  defaultKind: CategoryKind
  all: Category[]
  onClose: () => void
}) {
  const save = useSaveCategory()
  const setArchived = useSetCategoryArchived()
  const remove = useDeleteCategory()
  const { toast, confirm } = useFeedback()

  const kind = category?.kind ?? defaultKind
  const [name, setName] = useState(category?.name ?? '')
  const [icon, setIcon] = useState(category?.icon ?? '')
  const [color, setColor] = useState(category?.color ?? '#64748b')
  const [parentId, setParentId] = useState(category?.parent_id ?? '')
  const [error, setError] = useState<string | null>(null)

  const hasChildren = !!category && all.some((c) => c.parent_id === category.id)
  const parentOptions = all.filter((c) => c.kind === kind && !c.parent_id && !c.archived && c.id !== category?.id)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    try {
      await save.mutateAsync({
        id: category?.id,
        name: name.trim(),
        kind,
        icon: icon.trim() || null,
        color,
        parent_id: parentId || null,
      })
      onClose()
      toast(category ? 'Categoria atualizada' : 'Categoria criada')
    } catch (err) {
      setError(dbErrorMessage(err))
    }
  }

  async function handleArchive() {
    if (!category) return
    try {
      await setArchived.mutateAsync({ id: category.id, archived: !category.archived })
      onClose()
      toast(category.archived ? 'Categoria desarquivada' : 'Categoria arquivada')
    } catch (err) {
      setError(dbErrorMessage(err))
    }
  }

  async function handleDelete() {
    if (!category) return
    const ok = await confirm({
      title: `Excluir a categoria "${category.name}"?`,
      message: 'Só é possível excluir categorias sem lançamentos. Para manter o histórico, prefira arquivar.',
      confirmLabel: 'Excluir',
      tone: 'danger',
    })
    if (!ok) return
    try {
      await remove.mutateAsync(category.id)
      onClose()
      toast('Categoria excluída')
    } catch (err) {
      setError(dbErrorMessage(err))
    }
  }

  return (
    <Modal
      open
      title={`${category ? 'Editar' : 'Nova'} categoria de ${kind === 'expense' ? 'despesa' : 'receita'}`}
      onClose={onClose}

      footer={
        <Button type="submit" form="category-form" className="w-full" disabled={save.isPending}>
          {save.isPending ? 'Salvando...' : 'Salvar'}
        </Button>
      }
    >
      <form id="category-form" onSubmit={handleSubmit} className="flex flex-col gap-4">
        <TextField
          id="cat-name"
          label="Nome"
          required
          maxLength={60}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <TextField
          id="cat-icon"
          label="Ícone (emoji, opcional)"
          maxLength={4}
          placeholder="🛒"
          value={icon}
          onChange={(e) => setIcon(e.target.value)}
        />
        {!hasChildren && (
          <SelectField
            id="cat-parent"
            label="Subcategoria de"
            value={parentId}
            onChange={(e) => setParentId(e.target.value)}
          >
            <option value="">Nenhuma (categoria principal)</option>
            {parentOptions.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </SelectField>
        )}
        <ColorPicker value={color} onChange={setColor} />

        {error && <Alert tone="error">{error}</Alert>}

        {category && (
          <div className="flex gap-2">
            <Button type="button" variant="secondary" className="flex-1" onClick={handleArchive}>
              {category.archived ? 'Desarquivar' : 'Arquivar'}
            </Button>
            <Button type="button" variant="secondary" className="flex-1 text-red-600" onClick={handleDelete}>
              Excluir
            </Button>
          </div>
        )}
      </form>
    </Modal>
  )
}
