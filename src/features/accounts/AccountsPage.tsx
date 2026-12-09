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
  SelectField,
  TextField,
  Toggle,
} from '../../components/ui'
import { dbErrorMessage } from '../../lib/dbErrors'
import { useFeedback } from '../../components/feedback/FeedbackContext'
import MoneyInput from '../../components/MoneyInput'
import { formatCents } from '../../lib/money'
import { ACCOUNT_TYPE_LABELS, type Account, type AccountType } from '../../types/database'
import { useAccountBalances, useAccounts, useDeleteAccount, useSaveAccount, useSetAccountArchived } from './api'
import { useDataOwner } from '../sharing/DataOwnerContext'

export default function AccountsPage() {
  const { readOnly } = useDataOwner()
  const accounts = useAccounts()
  const balances = useAccountBalances()
  const [editing, setEditing] = useState<Account | 'new' | null>(null)
  const [showArchived, setShowArchived] = useState(false)

  const active = (accounts.data ?? []).filter((a) => !a.archived)
  const archived = (accounts.data ?? []).filter((a) => a.archived)
  const balanceOf = (id: string) => balances.data?.get(id) ?? 0
  const total = active.filter((a) => a.include_in_total).reduce((sum, a) => sum + balanceOf(a.id), 0)

  return (
    <section>
      <PageHeader
        title="Contas"
        action={!readOnly && <Button onClick={() => setEditing('new')}>+ Nova conta</Button>}
      />

      {accounts.isLoading ? (
        <ListSkeleton />
      ) : accounts.error ? (
        <Alert tone="error">{dbErrorMessage(accounts.error)}</Alert>
      ) : active.length === 0 && archived.length === 0 ? (
        <EmptyState
          title="Nenhuma conta ainda"
          description="Cadastre sua conta corrente, poupança ou carteira para começar."
          action={!readOnly && <Button onClick={() => setEditing('new')}>Criar primeira conta</Button>}
        />
      ) : (
        <div className="flex flex-col gap-4">
          <Card className="p-5">
            <p className="text-sm text-slate-600">Saldo total</p>
            <p className={`text-3xl font-bold ${total < 0 ? 'text-red-600' : 'text-slate-900'}`}>
              {formatCents(total)}
            </p>
            <p className="mt-1 text-xs text-slate-500">Considera apenas lançamentos pagos.</p>
          </Card>

          <Card>
            <ul className="divide-y divide-slate-100">
              {active.map((a) => (
                <AccountRow
                  key={a.id}
                  account={a}
                  balance={balanceOf(a.id)}
                  onClick={() => !readOnly && setEditing(a)}
                />
              ))}
            </ul>
          </Card>

          {archived.length > 0 && (
            <div>
              <Button variant="ghost" onClick={() => setShowArchived((v) => !v)}>
                {showArchived ? 'Ocultar' : 'Mostrar'} arquivadas ({archived.length})
              </Button>
              {showArchived && (
                <Card className="mt-2 opacity-70">
                  <ul className="divide-y divide-slate-100">
                    {archived.map((a) => (
                      <AccountRow
                        key={a.id}
                        account={a}
                        balance={balanceOf(a.id)}
                        onClick={() => !readOnly && setEditing(a)}
                      />
                    ))}
                  </ul>
                </Card>
              )}
            </div>
          )}
        </div>
      )}

      {editing && <AccountForm account={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </section>
  )
}

function AccountRow({ account, balance, onClick }: { account: Account; balance: number; onClick: () => void }) {
  return (
    <li>
      <button onClick={onClick} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-slate-50">
        <ColorDot color={account.color} icon="🏦" />
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">{account.name}</p>
          <p className="text-xs text-slate-500">
            {ACCOUNT_TYPE_LABELS[account.type]}
            {!account.include_in_total && ' · fora do total'}
          </p>
        </div>
        <span className={`font-semibold tabular-nums ${balance < 0 ? 'text-red-600' : ''}`}>
          {formatCents(balance)}
        </span>
      </button>
    </li>
  )
}

function AccountForm({ account, onClose }: { account: Account | null; onClose: () => void }) {
  const save = useSaveAccount()
  const setArchived = useSetAccountArchived()
  const remove = useDeleteAccount()
  const { toast, confirm } = useFeedback()

  const [name, setName] = useState(account?.name ?? '')
  const [type, setType] = useState<AccountType>(account?.type ?? 'checking')
  const [initial, setInitial] = useState<number | null>(account?.initial_balance_cents ?? null)
  const [color, setColor] = useState(account?.color ?? '#0f766e')
  const [includeInTotal, setIncludeInTotal] = useState(account?.include_in_total ?? true)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    const cents = initial ?? 0
    try {
      await save.mutateAsync({
        id: account?.id,
        name: name.trim(),
        type,
        initial_balance_cents: cents,
        color,
        include_in_total: includeInTotal,
      })
      onClose()
      toast(account ? 'Conta atualizada' : 'Conta criada')
    } catch (err) {
      setError(dbErrorMessage(err))
    }
  }

  async function handleArchive() {
    if (!account) return
    try {
      await setArchived.mutateAsync({ id: account.id, archived: !account.archived })
      onClose()
      toast(account.archived ? 'Conta desarquivada' : 'Conta arquivada')
    } catch (err) {
      setError(dbErrorMessage(err))
    }
  }

  async function handleDelete() {
    if (!account) return
    const ok = await confirm({
      title: `Excluir a conta "${account.name}"?`,
      message: 'Só é possível excluir contas sem lançamentos. Para guardar o histórico, prefira arquivar.',
      confirmLabel: 'Excluir',
      tone: 'danger',
    })
    if (!ok) return
    try {
      await remove.mutateAsync(account.id)
      onClose()
      toast('Conta excluída')
    } catch (err) {
      setError(dbErrorMessage(err))
    }
  }

  return (
    <Modal
      open
      title={account ? 'Editar conta' : 'Nova conta'}
      onClose={onClose}
      footer={
        <Button type="submit" form="account-form" className="w-full" disabled={save.isPending}>
          {save.isPending ? 'Salvando...' : 'Salvar'}
        </Button>
      }
    >
      <form id="account-form" onSubmit={handleSubmit} className="flex flex-col gap-4">
        <TextField
          id="acc-name"
          label="Nome"
          required
          maxLength={60}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <SelectField id="acc-type" label="Tipo" value={type} onChange={(e) => setType(e.target.value as AccountType)}>
          {Object.entries(ACCOUNT_TYPE_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </SelectField>
        <MoneyInput
          id="acc-initial"
          label="Saldo inicial"
          allowNegative
          hint="Quanto havia na conta quando você começou a usar o Julius. Toque em + / − para saldo negativo."
          value={initial}
          onChange={setInitial}
        />
        <ColorPicker value={color} onChange={setColor} />
        <Toggle id="acc-total" label="Somar no saldo total" checked={includeInTotal} onChange={setIncludeInTotal} />

        {error && <Alert tone="error">{error}</Alert>}

        {account && (
          <div className="flex gap-2">
            <Button type="button" variant="secondary" className="flex-1" onClick={handleArchive}>
              {account.archived ? 'Desarquivar' : 'Arquivar'}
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
