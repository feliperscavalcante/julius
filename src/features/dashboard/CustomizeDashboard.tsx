import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import { restrictToVerticalAxis, restrictToParentElement } from '@dnd-kit/modifiers'
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { GripVertical } from 'lucide-react'
import { useState } from 'react'
import { useFeedback } from '../../components/feedback/FeedbackContext'
import { Button, Modal, Toggle } from '../../components/ui'
import { dbErrorMessage } from '../../lib/dbErrors'
import { useSettings } from '../settings/SettingsContext'
import { DEFAULT_LAYOUT, resolveLayout, toLayout, type ResolvedBlock } from './layout'

/** Janela para mostrar, ocultar e reordenar (arrastando) os blocos do resumo. */
export default function CustomizeDashboard({ onClose }: { onClose: () => void }) {
  const { dashboard, setDashboard } = useSettings()
  const { toast } = useFeedback()
  const [blocks, setBlocks] = useState<ResolvedBlock[]>(() => resolveLayout(dashboard))
  const [saving, setSaving] = useState(false)

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    // No celular, segurar um instante antes de arrastar evita brigar com a rolagem
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  function onDragEnd({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return
    setBlocks((all) => {
      const from = all.findIndex((b) => b.id === active.id)
      const to = all.findIndex((b) => b.id === over.id)
      return arrayMove(all, from, to)
    })
  }

  async function save() {
    setSaving(true)
    try {
      await setDashboard(toLayout(blocks))
      toast('Resumo personalizado')
      onClose()
    } catch (err) {
      toast(dbErrorMessage(err), { tone: 'error' })
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open
      title="Personalizar resumo"
      onClose={onClose}
      footer={
        <div className="flex gap-2">
          <Button variant="secondary" onClick={() => setBlocks(resolveLayout(DEFAULT_LAYOUT))}>
            Restaurar padrão
          </Button>
          <Button className="flex-1" onClick={save} disabled={saving}>
            {saving ? 'Salvando...' : 'Salvar'}
          </Button>
        </div>
      }
    >
      <p className="mb-3 text-sm text-slate-600">
        Arraste pela alça <GripVertical size={14} className="inline align-[-2px]" aria-hidden="true" /> para mudar a
        ordem e use a chave para mostrar ou ocultar. O saldo do mês fica sempre no topo. Vale para o celular e o
        computador.
      </p>
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        modifiers={[restrictToVerticalAxis, restrictToParentElement]}
        onDragEnd={onDragEnd}
        accessibility={{
          screenReaderInstructions: {
            draggable: 'Para mover, pressione espaço, use as setas para cima e para baixo e pressione espaço de novo.',
          },
          announcements: {
            onDragStart: ({ active }) => `Movendo ${label(blocks, active.id)}.`,
            onDragOver: ({ active, over }) =>
              over ? `${label(blocks, active.id)} na posição de ${label(blocks, over.id)}.` : undefined,
            onDragEnd: ({ active }) => `${label(blocks, active.id)} solto.`,
            onDragCancel: ({ active }) => `Movimento de ${label(blocks, active.id)} cancelado.`,
          },
        }}
      >
        <SortableContext items={blocks.map((b) => b.id)} strategy={verticalListSortingStrategy}>
          <ul className="flex flex-col gap-2 select-none">
            {blocks.map((b) => (
              <SortableRow
                key={b.id}
                block={b}
                onToggle={(visible) => setBlocks((all) => all.map((x) => (x.id === b.id ? { ...x, visible } : x)))}
              />
            ))}
          </ul>
        </SortableContext>
      </DndContext>
    </Modal>
  )
}

function label(blocks: ResolvedBlock[], id: string | number) {
  return blocks.find((b) => b.id === id)?.label ?? ''
}

function SortableRow({ block, onToggle }: { block: ResolvedBlock; onToggle: (visible: boolean) => void }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: block.id,
  })
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`flex items-center gap-2 rounded-xl bg-white py-1 pr-2 ring-1 ring-slate-200 ${
        isDragging ? 'relative z-10 shadow-lg ring-brand-500' : ''
      }`}
    >
      <button
        ref={setActivatorNodeRef}
        {...attributes}
        {...listeners}
        aria-label={`Arrastar ${block.label}`}
        className="flex h-11 w-10 shrink-0 cursor-grab touch-none items-center justify-center text-slate-400 active:cursor-grabbing"
      >
        <GripVertical size={20} aria-hidden="true" />
      </button>
      <div className={`min-w-0 flex-1 ${block.visible ? '' : 'opacity-60'}`}>
        <Toggle id={`bloco-${block.id}`} label={block.label} checked={block.visible} onChange={onToggle} />
      </div>
    </li>
  )
}
