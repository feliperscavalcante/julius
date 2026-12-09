import { BellRing } from 'lucide-react'
import { useFeedback } from '../../components/feedback/FeedbackContext'
import { Button, Card, Toggle } from '../../components/ui'
import { dbErrorMessage } from '../../lib/dbErrors'
import { usePushReminders } from './push'

/** Preferências: ativar os lembretes de vencimento neste aparelho. */
export default function RemindersCard() {
  const { state, busy, enable, disable, test } = usePushReminders()
  const { toast } = useFeedback()

  async function run(action: () => Promise<void>, ok: string) {
    try {
      await action()
      toast(ok)
    } catch (err) {
      toast(err instanceof Error ? err.message : dbErrorMessage(err), { tone: 'error' })
    }
  }

  return (
    <Card className="p-5">
      <h2 className="mb-1 flex items-center gap-2 font-semibold">
        <BellRing size={18} aria-hidden="true" /> Lembretes de vencimento
      </h2>
      <p className="mb-3 text-sm text-slate-600">
        Um aviso por dia, às 9h, quando houver conta a pagar ou receber em 2 dias, no dia do vencimento ou atrasada (1,
        3 e 7 dias depois). Só para o que ainda não foi pago. Vale só para este aparelho.
      </p>

      {state === 'unsupported' && (
        <p className="text-sm text-slate-600">Este navegador não aceita notificações. No celular, use o Chrome.</p>
      )}
      {state === 'ios-needs-install' && (
        <p className="text-sm text-slate-600">
          No iPhone, primeiro adicione o Julius à Tela de Início (veja “Instalar o Julius” abaixo) e abra por lá.
        </p>
      )}
      {state === 'denied' && (
        <p className="text-sm text-slate-600">
          As notificações do Julius estão bloqueadas. Libere em Configurações do celular → Apps → Julius (ou Chrome) →
          Notificações, e volte aqui.
        </p>
      )}
      {(state === 'on' || state === 'off') && (
        <div className="flex flex-col gap-3">
          <Toggle
            id="lembretes"
            label="Ativar neste aparelho"
            checked={state === 'on'}
            onChange={(on) =>
              void (on
                ? run(enable, 'Lembretes ativados neste aparelho')
                : run(disable, 'Lembretes desativados neste aparelho'))
            }
          />
          {state === 'on' && (
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() => void run(test, 'Teste enviado. O aviso deve chegar em instantes.')}
            >
              Enviar teste
            </Button>
          )}
        </div>
      )}
    </Card>
  )
}
