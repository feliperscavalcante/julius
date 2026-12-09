import { Check, Monitor, Moon, Sun } from 'lucide-react'
import { Card, PageHeader, Toggle } from '../../components/ui'
import InstallCard from '../pwa/InstallCard'
import RemindersCard from '../reminders/RemindersCard'
import { useSettings } from './SettingsContext'
import { ACCENTS, type ThemePreference } from './theme'

const THEMES: { value: ThemePreference; label: string; Icon: typeof Sun }[] = [
  { value: 'system', label: 'Automático', Icon: Monitor },
  { value: 'light', label: 'Claro', Icon: Sun },
  { value: 'dark', label: 'Escuro', Icon: Moon },
]

export default function PreferencesPage() {
  const { theme, setTheme, accent, setAccent, hideValues, setHideValues } = useSettings()

  return (
    <section className="flex flex-col gap-4">
      <PageHeader title="Preferências" />

      <Card className="flex flex-col gap-5 p-5">
        <div>
          <h2 className="font-semibold">Tema</h2>
          <p className="mb-3 text-sm text-slate-500">"Automático" segue o tema do seu celular ou computador.</p>
          <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Tema">
            {THEMES.map(({ value, label, Icon }) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={theme === value}
                onClick={() => void setTheme(value)}
                className={`flex flex-col items-center gap-1.5 rounded-xl py-3 text-sm font-medium transition ${
                  theme === value
                    ? 'bg-brand-50 text-brand-700 ring-2 ring-brand-600'
                    : 'text-slate-700 ring-1 ring-slate-200'
                }`}
              >
                <Icon aria-hidden="true" size={22} />
                {label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <h2 className="font-semibold">Cor de destaque</h2>
          <p className="mb-3 text-sm text-slate-500">Usada nos botões, na navegação e nos gráficos de progresso.</p>
          <div className="flex flex-wrap gap-3" role="radiogroup" aria-label="Cor de destaque">
            {ACCENTS.map((a) => {
              const selected = a.hex.toLowerCase() === accent.toLowerCase()
              return (
                <button
                  key={a.key}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  aria-label={a.label}
                  title={a.label}
                  onClick={() => void setAccent(a.hex)}
                  className={`flex h-11 w-11 items-center justify-center rounded-full text-white ring-offset-2 ring-offset-white transition ${
                    selected ? 'ring-2 ring-slate-900' : ''
                  }`}
                  style={{ backgroundColor: a.shades['600'] }}
                >
                  {selected && <Check aria-hidden="true" size={20} strokeWidth={3} />}
                </button>
              )
            })}
          </div>
        </div>
      </Card>

      <Card className="p-5">
        <h2 className="mb-2 font-semibold">Privacidade</h2>
        <Toggle
          id="pref-hide"
          label="Ocultar valores ao abrir o app"
          checked={hideValues}
          onChange={(v) => void setHideValues(v)}
        />
        <p className="mt-1 text-xs text-slate-500">Também dá para alternar pelo ícone de olho no topo da tela.</p>
      </Card>
      <RemindersCard />
      <InstallCard />
    </section>
  )
}
