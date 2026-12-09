import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Card } from '../../components/ui'
import { supabase } from '../../lib/supabase'
import { useAccounts } from '../accounts/api'
import { useAuth } from '../auth/AuthContext'
import { useCards } from '../cards/api'

const isStandalone = () =>
  window.matchMedia?.('(display-mode: standalone)').matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true

function readFlags(key: string): Record<string, boolean> {
  try {
    return JSON.parse(localStorage.getItem(key) ?? '{}')
  } catch {
    return {}
  }
}

function writeFlags(key: string, flags: Record<string, boolean>) {
  try {
    localStorage.setItem(key, JSON.stringify(flags))
  } catch {
    // Sem armazenamento local (modo privado): o roteiro só não lembra o que foi pulado
  }
}

/** Existe pelo menos um lançamento? (consulta leve, só a contagem) */
function useHasTransactions() {
  const { user } = useAuth()
  return useQuery({
    queryKey: ['transactions', user?.id, 'any'],
    enabled: !!user,
    queryFn: async () => {
      const { count, error } = await supabase
        .from('transactions')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', user!.id)
      if (error) throw error
      return (count ?? 0) > 0
    },
  })
}

/**
 * Roteiro de primeiros passos no dashboard.
 * Some sozinho quando tudo estiver feito, ou quando o usuário dispensar.
 */
export default function GettingStarted() {
  const { user } = useAuth()
  const accounts = useAccounts()
  const cards = useCards()
  const hasTransactions = useHasTransactions()
  const storageKey = `julius:primeiros-passos:${user?.id}`
  const [flags, setFlags] = useState(() => readFlags(storageKey))
  const [showInstallHelp, setShowInstallHelp] = useState(false)

  if (accounts.isLoading || cards.isLoading || hasTransactions.isLoading || flags.dismissed) return null

  function setFlag(name: string) {
    const next = { ...flags, [name]: true }
    setFlags(next)
    writeFlags(storageKey, next)
  }

  const steps = [
    {
      key: 'account',
      title: 'Cadastre sua primeira conta',
      description: 'Conta corrente, poupança ou carteira, com o saldo de hoje.',
      done: (accounts.data ?? []).length > 0,
      action: <Link to="/contas">Cadastrar conta</Link>,
    },
    {
      key: 'card',
      title: 'Cadastre seus cartões de crédito',
      description: 'Com o dia de fechamento e de vencimento da fatura.',
      done: (cards.data ?? []).length > 0 || !!flags.skipCard,
      action: <Link to="/cartoes">Cadastrar cartão</Link>,
      skip: () => setFlag('skipCard'),
    },
    {
      key: 'transaction',
      title: 'Faça o primeiro lançamento',
      description: 'Uma despesa, receita ou compra no cartão.',
      done: !!hasTransactions.data,
      action: <Link to="/lancamentos">Lançar agora</Link>,
    },
    {
      key: 'install',
      title: 'Instale o Julius no celular',
      description: 'Abre direto da tela inicial, em tela cheia, como um aplicativo.',
      done: isStandalone() || !!flags.installed,
      action: (
        <button type="button" onClick={() => setShowInstallHelp((v) => !v)}>
          Como instalar
        </button>
      ),
      skip: () => setFlag('installed'),
    },
  ]

  const doneCount = steps.filter((s) => s.done).length
  if (doneCount === steps.length) return null
  const nextKey = steps.find((s) => !s.done)?.key

  return (
    <Card className="p-5">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div>
          <p className="font-semibold">Primeiros passos</p>
          <p className="text-xs text-slate-500">
            {doneCount} de {steps.length} concluídos
          </p>
        </div>
        <button className="text-xs font-medium text-slate-500 underline" onClick={() => setFlag('dismissed')}>
          Dispensar
        </button>
      </div>
      <div className="mb-4 h-1.5 overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
        <div className="h-full rounded-full bg-brand-600" style={{ width: `${(doneCount / steps.length) * 100}%` }} />
      </div>
      <ol className="flex flex-col gap-3">
        {steps.map((s, i) => (
          <li key={s.key} className="flex gap-3">
            <span
              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                s.done
                  ? 'bg-brand-600 text-white'
                  : s.key === nextKey
                    ? 'bg-brand-100 text-brand-900'
                    : 'bg-slate-100 text-slate-500'
              }`}
              aria-hidden="true"
            >
              {s.done ? '✓' : i + 1}
            </span>
            <div className="min-w-0 flex-1">
              <p className={`text-sm font-medium ${s.done ? 'text-slate-400 line-through' : ''}`}>{s.title}</p>
              {!s.done && (
                <>
                  <p className="text-xs text-slate-500">{s.description}</p>
                  <div className="mt-1 flex gap-4 text-sm font-semibold text-brand-700">
                    {s.action}
                    {s.skip && (
                      <button type="button" className="font-normal text-slate-500" onClick={s.skip}>
                        {s.key === 'install' ? 'Já instalei' : 'Pular'}
                      </button>
                    )}
                  </div>
                  {s.key === 'install' && showInstallHelp && (
                    <div className="mt-2 rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
                      <p>
                        <strong>Android (Chrome):</strong> menu ⋮ → <em>Instalar app</em> ou{' '}
                        <em>Adicionar à tela inicial</em>.
                      </p>
                      <p className="mt-1">
                        <strong>iPhone (Safari):</strong> botão Compartilhar → <em>Adicionar à Tela de Início</em>.
                      </p>
                    </div>
                  )}
                </>
              )}
            </div>
          </li>
        ))}
      </ol>
    </Card>
  )
}
