import type { ReactNode } from 'react'
import type { Category } from '../types/database'
import { Check } from 'lucide-react'
import { Button, ColorDot, Modal } from './ui'

/* ------------------------------------------------------------------ */
/* Categoria: grade de ícones tocáveis + subcategorias em botões        */
/* ------------------------------------------------------------------ */

interface CategoryPickerProps {
  label: string
  /** Categorias do tipo certo (receita ou despesa), já sem as arquivadas */
  categories: Category[]
  value: string
  onChange: (id: string) => void
}

export function CategoryPicker({ label, categories, value, onChange }: CategoryPickerProps) {
  const parents = categories.filter((c) => !c.parent_id)
  const selected = categories.find((c) => c.id === value)
  const activeParentId = selected ? (selected.parent_id ?? selected.id) : null
  const children = activeParentId ? categories.filter((c) => c.parent_id === activeParentId) : []
  const activeParent = parents.find((p) => p.id === activeParentId)

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1.5 text-sm font-medium text-slate-700">{label}</legend>
      <div className="grid grid-cols-4 gap-2 sm:grid-cols-5" role="radiogroup" aria-label={label}>
        {parents.map((c) => {
          const isActive = c.id === activeParentId
          return (
            <button
              key={c.id}
              type="button"
              role="radio"
              aria-checked={isActive}
              onClick={() => onChange(isActive && value === c.id ? '' : c.id)}
              className={`flex min-w-0 flex-col items-center gap-1 rounded-xl px-1 py-2 text-center transition ${
                isActive ? 'bg-brand-50 ring-2 ring-brand-600' : 'ring-1 ring-slate-200 hover:bg-slate-50'
              }`}
            >
              <ColorDot color={c.color} icon={c.icon} />
              <span className="w-full truncate text-[11px] font-medium leading-tight text-slate-700">{c.name}</span>
            </button>
          )
        })}
      </div>

      {activeParent && children.length > 0 && (
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={`Subcategoria de ${activeParent.name}`}>
          <Chip active={value === activeParent.id} onClick={() => onChange(activeParent.id)}>
            {activeParent.name} (geral)
          </Chip>
          {children.map((c) => (
            <Chip key={c.id} active={value === c.id} onClick={() => onChange(c.id)}>
              {c.icon ? `${c.icon} ` : ''}
              {c.name}
            </Chip>
          ))}
        </div>
      )}

      {value && (
        <button
          type="button"
          className="self-start text-xs font-medium text-slate-500 underline"
          onClick={() => onChange('')}
        >
          Remover categoria
        </button>
      )}
    </fieldset>
  )
}

/* ------------------------------------------------------------------ */
/* Conta ou cartão: botões em linha com rolagem horizontal              */
/* ------------------------------------------------------------------ */

export interface SourceOption {
  value: string
  label: string
  icon: string
  color: string
}

interface ChipPickerProps {
  label: string
  options: SourceOption[]
  value: string
  onChange: (value: string) => void
  disabled?: boolean
  hint?: string
}

export function ChipPicker({ label, options, value, onChange, disabled, hint }: ChipPickerProps) {
  return (
    <fieldset className="flex min-w-0 flex-col gap-1.5" disabled={disabled}>
      <legend className="mb-1.5 text-sm font-medium text-slate-700">{label}</legend>
      <div className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1" role="radiogroup" aria-label={label}>
        {options.map((o) => (
          <Chip key={o.value} active={value === o.value} onClick={() => onChange(o.value)}>
            <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: o.color }} />
            <span aria-hidden="true">{o.icon}</span>
            {o.label}
          </Chip>
        ))}
      </div>
      {hint && <p className="text-xs text-slate-500">{hint}</p>}
    </fieldset>
  )
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={active}
      onClick={onClick}
      className={`inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full px-4 text-sm font-medium whitespace-nowrap transition disabled:cursor-not-allowed disabled:opacity-60 ${
        active ? 'bg-brand-700 text-white' : 'bg-white text-slate-700 ring-1 ring-slate-300 hover:bg-slate-50'
      }`}
    >
      {children}
    </button>
  )
}

/* ------------------------------------------------------------------ */
/* Janelas de escolha usadas pelo formulário em linhas                   */
/* ------------------------------------------------------------------ */

/** Lista de contas ou cartões; tocar escolhe e fecha. */
export function OptionSheet({
  title,
  options,
  value,
  onChange,
  onClose,
}: {
  title: string
  options: SourceOption[]
  value: string
  onChange: (value: string) => void
  onClose: () => void
}) {
  return (
    <Modal open title={title} onClose={onClose}>
      <ul className="-mx-2 flex flex-col" role="radiogroup" aria-label={title}>
        {options.map((o) => (
          <li key={o.value}>
            <button
              type="button"
              role="radio"
              aria-checked={o.value === value}
              onClick={() => {
                onChange(o.value)
                onClose()
              }}
              className={`flex w-full items-center gap-3 rounded-xl px-2 py-2.5 text-left ${
                o.value === value ? 'bg-brand-50' : 'hover:bg-slate-50'
              }`}
            >
              <ColorDot color={o.color} icon={o.icon} />
              <span className="min-w-0 flex-1 truncate font-medium">{o.label}</span>
              {o.value === value && <Check size={18} aria-hidden="true" className="text-brand-700" />}
            </button>
          </li>
        ))}
        {options.length === 0 && <li className="px-2 py-3 text-sm text-slate-500">Nada cadastrado ainda.</li>}
      </ul>
    </Modal>
  )
}

/**
 * Grade de categorias. Categoria sem subcategorias escolhe e fecha;
 * com subcategorias, mostra as opções e fecha ao escolher uma delas.
 */
export function CategorySheet({
  categories,
  value,
  onChange,
  onClose,
}: {
  categories: Category[]
  value: string
  onChange: (id: string) => void
  onClose: () => void
}) {
  function pick(id: string) {
    onChange(id)
    const c = categories.find((x) => x.id === id)
    const hasChildren = c && !c.parent_id && categories.some((x) => x.parent_id === c.id)
    if (!id || !hasChildren || c.id === value) onClose()
  }
  return (
    <Modal
      open
      title="Categoria"
      onClose={onClose}
      footer={
        <Button type="button" className="w-full" onClick={onClose}>
          Concluir
        </Button>
      }
    >
      <CategoryPicker label="Escolha a categoria" categories={categories} value={value} onChange={pick} />
    </Modal>
  )
}
