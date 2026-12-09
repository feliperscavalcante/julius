import { Download, History, RotateCcw, Trash2, Upload } from 'lucide-react'
import { useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { useFeedback } from '../../components/feedback/FeedbackContext'
import { Alert, Button, Card, EmptyState, ListSkeleton, Modal, PageHeader, TextField } from '../../components/ui'
import { dbErrorMessage } from '../../lib/dbErrors'
import { backupSummary, BackupFileError, parseBackupFile } from './backupFile'
import {
  downloadSnapshot,
  ORIGIN_LABELS,
  useCreateSnapshot,
  useDeleteSnapshot,
  useImportSnapshot,
  useRestoreSnapshot,
  useSnapshots,
  type SnapshotInfo,
} from './api'

const dateTime = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
const formatDateTime = (iso: string) => dateTime.format(new Date(iso))

const ORIGIN_STYLES = {
  manual: 'bg-brand-50 text-brand-700',
  auto: 'bg-slate-100 text-slate-600',
  pre_restore: 'bg-amber-50 text-amber-700',
  import: 'bg-sky-50 text-sky-700',
} as const

export default function BackupsPage() {
  const snapshots = useSnapshots()
  const restore = useRestoreSnapshot()
  const remove = useDeleteSnapshot()
  const importSnapshot = useImportSnapshot()
  const { toast, confirm } = useFeedback()
  const [creating, setCreating] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)

  async function handleRestore(s: SnapshotInfo) {
    const ok = await confirm({
      title: 'Restaurar este ponto?',
      message: `Todas as suas contas, cartões, categorias, lançamentos e objetivos voltam a ser como em ${formatDateTime(
        s.created_at,
      )}. O que foi feito depois some. Antes, o Julius guarda uma cópia do estado atual para você poder desfazer.`,
      confirmLabel: 'Restaurar',
      tone: 'danger',
    })
    if (!ok) return
    try {
      setBusyId(s.id)
      const backupId = await restore.mutateAsync(s.id)
      toast('Dados restaurados', {
        action: {
          label: 'Desfazer',
          onClick: async () => {
            try {
              await restore.mutateAsync(backupId)
              toast('Restauração desfeita')
            } catch (err) {
              toast(dbErrorMessage(err), { tone: 'error' })
            }
          },
        },
      })
    } catch (err) {
      toast(dbErrorMessage(err), { tone: 'error' })
    } finally {
      setBusyId(null)
    }
  }

  async function handleDownload(s: SnapshotInfo) {
    try {
      setBusyId(s.id)
      await downloadSnapshot(s)
      toast('Backup baixado')
    } catch (err) {
      toast(dbErrorMessage(err), { tone: 'error' })
    } finally {
      setBusyId(null)
    }
  }

  async function handleDelete(s: SnapshotInfo) {
    const ok = await confirm({
      title: 'Excluir este ponto de restauração?',
      message: 'Seus dados atuais não mudam. Só não será mais possível voltar para este ponto.',
      confirmLabel: 'Excluir',
      tone: 'danger',
    })
    if (!ok) return
    try {
      await remove.mutateAsync(s.id)
      toast('Ponto de restauração excluído')
    } catch (err) {
      toast(dbErrorMessage(err), { tone: 'error' })
    }
  }

  async function handleFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      const data = parseBackupFile(await file.text())
      const summary = backupSummary(data)
      await importSnapshot.mutateAsync({ label: `Importado: ${file.name}`, data })
      toast(
        `Arquivo importado (${summary.transactions} lançamentos). Para usar, toque em Restaurar no ponto "Importado".`,
        { duration: 8000 },
      )
    } catch (err) {
      toast(err instanceof BackupFileError ? err.message : dbErrorMessage(err), { tone: 'error' })
    }
  }

  return (
    <section className="flex flex-col gap-4">
      <PageHeader title="Pontos de restauração" />

      <Card className="flex gap-3 p-4">
        <History aria-hidden="true" size={22} className="mt-0.5 shrink-0 text-brand-700" />
        <p className="text-sm text-slate-600">
          Um ponto de restauração é uma cópia de todas as suas contas, cartões, categorias, lançamentos e objetivos. O
          Julius cria um automaticamente toda semana e antes de cada restauração. Você também pode criar um antes de
          mudanças grandes e baixar como arquivo para guardar fora do app.
        </p>
      </Card>

      <div className="grid grid-cols-2 gap-2">
        <Button onClick={() => setCreating(true)}>Criar ponto agora</Button>
        <Button variant="secondary" onClick={() => fileInput.current?.click()} disabled={importSnapshot.isPending}>
          <Upload aria-hidden="true" size={16} className="mr-1.5" />
          Importar arquivo
        </Button>
        <input ref={fileInput} type="file" accept="application/json,.json" className="hidden" onChange={handleFile} />
      </div>

      {snapshots.isLoading ? (
        <ListSkeleton rows={3} />
      ) : snapshots.error ? (
        <Alert tone="error">{dbErrorMessage(snapshots.error)}</Alert>
      ) : (snapshots.data ?? []).length === 0 ? (
        <EmptyState
          title="Nenhum ponto de restauração ainda"
          description="O primeiro automático é criado na próxima vez que você abrir o app com alguma conta cadastrada."
        />
      ) : (
        <Card>
          <ul className="divide-y divide-slate-100">
            {(snapshots.data ?? []).map((s) => (
              <li key={s.id} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{s.label}</p>
                  <p className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    {formatDateTime(s.created_at)}
                    <span className={`rounded-full px-2 py-0.5 font-semibold ${ORIGIN_STYLES[s.origin]}`}>
                      {ORIGIN_LABELS[s.origin]}
                    </span>
                  </p>
                </div>
                <div className="flex shrink-0 gap-1">
                  <Button
                    variant="secondary"
                    className="h-9"
                    disabled={busyId === s.id}
                    onClick={() => void handleRestore(s)}
                  >
                    <RotateCcw aria-hidden="true" size={16} className="mr-1.5" />
                    {busyId === s.id && restore.isPending ? 'Restaurando...' : 'Restaurar'}
                  </Button>
                  <Button
                    variant="ghost"
                    className="h-9"
                    aria-label={`Baixar ${s.label}`}
                    title="Baixar arquivo"
                    disabled={busyId === s.id}
                    onClick={() => void handleDownload(s)}
                  >
                    <Download aria-hidden="true" size={18} />
                  </Button>
                  <Button
                    variant="ghost"
                    className="h-9 text-red-600"
                    aria-label={`Excluir ${s.label}`}
                    title="Excluir"
                    onClick={() => void handleDelete(s)}
                  >
                    <Trash2 aria-hidden="true" size={18} />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {creating && <CreateForm onClose={() => setCreating(false)} />}
    </section>
  )
}

function CreateForm({ onClose }: { onClose: () => void }) {
  const create = useCreateSnapshot()
  const { toast } = useFeedback()
  const [label, setLabel] = useState(`Ponto de ${formatDateTime(new Date().toISOString())}`)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    try {
      await create.mutateAsync({ label })
      onClose()
      toast('Ponto de restauração criado')
    } catch (err) {
      setError(dbErrorMessage(err))
    }
  }

  return (
    <Modal
      open
      title="Criar ponto de restauração"
      onClose={onClose}
      footer={
        <Button type="submit" form="snapshot-form" className="w-full" disabled={create.isPending}>
          {create.isPending ? 'Criando...' : 'Criar'}
        </Button>
      }
    >
      <form id="snapshot-form" onSubmit={handleSubmit} className="flex flex-col gap-4">
        <TextField
          id="snapshot-label"
          label="Nome"
          required
          maxLength={80}
          hint='Ex.: "Antes de reorganizar as categorias"'
          value={label}
          onChange={(e) => setLabel(e.target.value)}
        />
        {error && <Alert tone="error">{error}</Alert>}
      </form>
    </Modal>
  )
}
