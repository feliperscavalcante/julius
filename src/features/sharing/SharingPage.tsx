import { Eye, ShieldCheck, UserMinus, UserPlus } from 'lucide-react'
import { useState, type FormEvent, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { useFeedback } from '../../components/feedback/FeedbackContext'
import { Alert, Button, Card, ListSkeleton, Modal, PageHeader, TextField } from '../../components/ui'
import { formatShortDate } from '../../lib/dates'
import { dbErrorMessage } from '../../lib/dbErrors'
import { ShareError, useRemoveShare, useShares, useShareWithEmail, type ShareWithPerson } from './api'
import { useDataOwner } from './DataOwnerContext'

export default function SharingPage() {
  const shares = useShares()
  const remove = useRemoveShare()
  const { viewAs, ownerId, readOnly, stopViewing } = useDataOwner()
  const { toast, confirm } = useFeedback()
  const navigate = useNavigate()
  const [adding, setAdding] = useState(false)

  async function handleRevoke(s: ShareWithPerson) {
    const ok = await confirm({
      title: `Parar de compartilhar com ${s.person_name}?`,
      message: 'A pessoa deixa de ver seus dados na hora. Você pode compartilhar de novo quando quiser.',
      confirmLabel: 'Parar de compartilhar',
      tone: 'danger',
    })
    if (!ok) return
    try {
      await remove.mutateAsync(s.id)
      toast(`${s.person_name} não vê mais seus dados`)
    } catch (err) {
      toast(dbErrorMessage(err), { tone: 'error' })
    }
  }

  async function handleLeave(s: ShareWithPerson) {
    const ok = await confirm({
      title: `Deixar de ver as finanças de ${s.person_name}?`,
      message: 'Para voltar a ver, a pessoa precisa compartilhar de novo com você.',
      confirmLabel: 'Deixar de ver',
      tone: 'danger',
    })
    if (!ok) return
    try {
      if (readOnly && ownerId === s.person_id) stopViewing()
      await remove.mutateAsync(s.id)
      toast('Compartilhamento removido')
    } catch (err) {
      toast(dbErrorMessage(err), { tone: 'error' })
    }
  }

  function openShared(s: ShareWithPerson) {
    viewAs(s.person_id, s.person_name)
    navigate('/')
  }

  return (
    <section className="flex flex-col gap-4">
      <PageHeader title="Compartilhamento" />

      <Card className="flex gap-3 p-4">
        <ShieldCheck aria-hidden="true" size={22} className="mt-0.5 shrink-0 text-brand-700" />
        <p className="text-sm text-slate-600">
          Quem recebe o compartilhamento <strong>vê</strong> todas as suas contas, cartões, faturas e lançamentos, mas{' '}
          <strong>nunca pode alterar nada</strong>. Seus pontos de restauração e preferências não são compartilhados.
        </p>
      </Card>

      {shares.isLoading ? (
        <ListSkeleton rows={2} />
      ) : shares.error ? (
        <Alert tone="error">{dbErrorMessage(shares.error)}</Alert>
      ) : (
        <>
          <div>
            <div className="mb-2 flex items-center justify-between gap-3">
              <h2 className="text-lg font-semibold">Quem vê as minhas finanças</h2>
              <Button onClick={() => setAdding(true)}>
                <UserPlus aria-hidden="true" size={16} className="mr-1.5" />
                Compartilhar
              </Button>
            </div>
            {shares.data!.given.length === 0 ? (
              <Card className="p-4 text-sm text-slate-500">Você ainda não compartilhou seus dados com ninguém.</Card>
            ) : (
              <Card>
                <ul className="divide-y divide-slate-100">
                  {shares.data!.given.map((s) => (
                    <PersonRow key={s.id} share={s} subtitle={`Desde ${formatShortDate(s.created_at.slice(0, 10))}`}>
                      <Button variant="ghost" className="h-9 text-red-600" onClick={() => void handleRevoke(s)}>
                        <UserMinus aria-hidden="true" size={16} className="mr-1.5" />
                        Remover
                      </Button>
                    </PersonRow>
                  ))}
                </ul>
              </Card>
            )}
          </div>

          <div>
            <h2 className="mb-2 text-lg font-semibold">Finanças compartilhadas comigo</h2>
            {shares.data!.received.length === 0 ? (
              <Card className="p-4 text-sm text-slate-500">
                Ninguém compartilhou dados com você ainda. Quando alguém compartilhar, a pessoa aparece aqui.
              </Card>
            ) : (
              <Card>
                <ul className="divide-y divide-slate-100">
                  {shares.data!.received.map((s) => (
                    <PersonRow key={s.id} share={s} subtitle="Somente leitura">
                      <Button className="h-9" onClick={() => openShared(s)}>
                        <Eye aria-hidden="true" size={16} className="mr-1.5" />
                        Ver
                      </Button>
                      <Button
                        variant="ghost"
                        className="h-9 text-slate-500"
                        aria-label={`Deixar de ver as finanças de ${s.person_name}`}
                        onClick={() => void handleLeave(s)}
                      >
                        <UserMinus aria-hidden="true" size={16} />
                      </Button>
                    </PersonRow>
                  ))}
                </ul>
              </Card>
            )}
          </div>
        </>
      )}

      {adding && <ShareForm onClose={() => setAdding(false)} />}
    </section>
  )
}

function PersonRow({ share, subtitle, children }: { share: ShareWithPerson; subtitle: string; children: ReactNode }) {
  return (
    <li className="flex items-center gap-3 px-4 py-3">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-100 font-bold text-brand-900">
        {share.person_name.charAt(0).toUpperCase()}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">{share.person_name}</p>
        <p className="text-xs text-slate-500">{subtitle}</p>
      </div>
      <div className="flex shrink-0 items-center gap-1">{children}</div>
    </li>
  )
}

function ShareForm({ onClose }: { onClose: () => void }) {
  const share = useShareWithEmail()
  const { toast } = useFeedback()
  const [email, setEmail] = useState('')
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    try {
      await share.mutateAsync(email)
      onClose()
      toast('Compartilhado! A pessoa já pode ver suas finanças.')
    } catch (err) {
      setError(err instanceof ShareError ? err.message : dbErrorMessage(err))
    }
  }

  return (
    <Modal
      open
      title="Compartilhar minhas finanças"
      onClose={onClose}
      footer={
        <Button type="submit" form="share-form" className="w-full" disabled={share.isPending}>
          {share.isPending ? 'Compartilhando...' : 'Compartilhar'}
        </Button>
      }
    >
      <form id="share-form" onSubmit={handleSubmit} className="flex flex-col gap-4">
        <TextField
          id="share-email"
          label="E-mail da pessoa"
          type="email"
          inputMode="email"
          autoComplete="email"
          required
          autoFocus
          hint="A pessoa precisa ter uma conta no Julius com este e-mail."
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <p className="text-sm text-slate-600">
          Ela poderá <strong>ver</strong> suas contas, cartões, faturas e lançamentos, mas não poderá alterar nada. Você
          pode parar de compartilhar a qualquer momento.
        </p>
        {error && <Alert tone="error">{error}</Alert>}
      </form>
    </Modal>
  )
}
