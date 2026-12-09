import { ArrowDown, ArrowUp } from 'lucide-react'
import { useState } from 'react'
import { useFeedback } from '../../components/feedback/FeedbackContext'
import { Button, Modal, Toggle } from '../../components/ui'
import { dbErrorMessage } from '../../lib/dbErrors'
import { useSettings } from '../settings/SettingsContext'
import { DEFAULT_LAYOUT, moveBlock, resolveLayout, toLayout, type ResolvedBlock } from './layout'

/** Janela para mostrar, ocultar e reordenar os blocos do resumo. */
export default function CustomizeDashboard({ onClose }: { onClose: () => void }) {
  const { dashboard, setDashboard } = useSettings()
  const { toast } = useFeedback()
  const [blocks, setBlocks] = useState<ResolvedBlock[]>(() => resolveLayout(dashboard))
  const [saving, setSaving] = useState(false)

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
        O saldo do mês fica sempre no topo. Escolha o que mais aparece abaixo dele e em que ordem. Vale para o celular e
        o computador.
      </p>
      <ul className="flex flex-col divide-y divide-slate-100">
        {blocks.map((b, i) => (
          <li key={b.id} className="flex items-center gap-2 py-1">
            <div className="min-w-0 flex-1">
              <Toggle
                id={`bloco-${b.id}`}
                label={b.label}
                checked={b.visible}
                onChange={(visible) => setBlocks((all) => all.map((x) => (x.id === b.id ? { ...x, visible } : x)))}
              />
            </div>
            <button
              className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 disabled:opacity-30"
              aria-label={`Subir ${b.label}`}
              disabled={i === 0}
              onClick={() => setBlocks((all) => moveBlock(all, i, -1))}
            >
              <ArrowUp size={18} aria-hidden="true" />
            </button>
            <button
              className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 disabled:opacity-30"
              aria-label={`Descer ${b.label}`}
              disabled={i === blocks.length - 1}
              onClick={() => setBlocks((all) => moveBlock(all, i, 1))}
            >
              <ArrowDown size={18} aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
    </Modal>
  )
}
