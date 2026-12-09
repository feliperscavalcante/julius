import { Download, Share, SquarePlus } from 'lucide-react'
import { useFeedback } from '../../components/feedback/FeedbackContext'
import { Button, Card } from '../../components/ui'
import { useInstall } from './install'

/** Cartão das Preferências com o botão de instalar ou as instruções do aparelho. */
export default function InstallCard() {
  const { state, install } = useInstall()
  const { toast } = useFeedback()

  return (
    <Card className="p-5">
      <h2 className="mb-1 font-semibold">Instalar o Julius</h2>
      {state === 'installed' ? (
        <p className="text-sm text-slate-600">O app já está instalado neste aparelho. ✅</p>
      ) : state === 'available' ? (
        <>
          <p className="mb-3 text-sm text-slate-600">
            Abre em tela cheia, com ícone na tela inicial, como um aplicativo. Seus dados continuam sincronizados.
          </p>
          <Button
            onClick={async () => {
              if (await install()) toast('Julius instalado')
            }}
          >
            <Download size={18} aria-hidden="true" className="mr-2" />
            Instalar aplicativo
          </Button>
        </>
      ) : state === 'ios' ? (
        <ol className="flex list-decimal flex-col gap-1 pl-5 text-sm text-slate-600">
          <li>Abra o Julius no Safari.</li>
          <li>
            Toque em Compartilhar <Share size={14} className="inline align-[-2px]" aria-hidden="true" />.
          </li>
          <li>
            Escolha “Adicionar à Tela de Início”{' '}
            <SquarePlus size={14} className="inline align-[-2px]" aria-hidden="true" />.
          </li>
        </ol>
      ) : (
        <p className="text-sm text-slate-600">
          No celular Android, abra no Chrome e toque em ⋮ → “Instalar app” (ou “Adicionar à tela inicial”). No
          computador, use o ícone de instalar na barra de endereço do Chrome ou do Edge.
        </p>
      )}
    </Card>
  )
}
