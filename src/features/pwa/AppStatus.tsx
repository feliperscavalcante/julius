import { RefreshCw, WifiOff } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'

/**
 * Avisos de sistema no rodapé: sem internet e nova versão disponível.
 * A atualização espera o toque da pessoa, para não recarregar no meio de um formulário.
 */
export default function AppStatus() {
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine))
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      // Procura versão nova a cada hora com o app aberto
      if (registration) setInterval(() => void registration.update(), 60 * 60 * 1000)
    },
  })

  useEffect(() => {
    const on = () => setOnline(true)
    const off = () => setOnline(false)
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    return () => {
      window.removeEventListener('online', on)
      window.removeEventListener('offline', off)
    }
  }, [])

  if (online && !needRefresh) return null

  return (
    <div
      role="status"
      className="fixed inset-x-0 bottom-[max(5.5rem,calc(env(safe-area-inset-bottom)+5rem))] z-40 flex flex-col items-center gap-2 px-4 print:hidden"
    >
      {!online && (
        <p className="flex items-center gap-2 rounded-full bg-slate-900 px-4 py-2 text-sm text-white shadow-lg">
          <WifiOff size={16} aria-hidden="true" />
          Sem internet. Os dados aparecem de novo quando a conexão voltar.
        </p>
      )}
      {needRefresh && (
        <p className="flex items-center gap-3 rounded-full bg-slate-900 py-2 pr-2 pl-4 text-sm text-white shadow-lg">
          Nova versão do Julius disponível.
          <button
            onClick={() => void updateServiceWorker(true)}
            className="flex items-center gap-1 rounded-full bg-white px-3 py-1 font-semibold text-slate-900"
          >
            <RefreshCw size={14} aria-hidden="true" /> Atualizar
          </button>
        </p>
      )}
    </div>
  )
}
