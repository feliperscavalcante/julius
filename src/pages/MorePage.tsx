import { BarChart3, ChevronRight, Tags, Target, Users, type LucideIcon } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Card, PageHeader } from '../components/ui'

export const MORE_ITEMS: { to: string; label: string; description: string; Icon: LucideIcon }[] = [
  { to: '/objetivos', label: 'Objetivos', description: 'Metas e quanto guardar por mês', Icon: Target },
  { to: '/relatorios', label: 'Relatórios', description: 'Análises por período e exportação', Icon: BarChart3 },
  { to: '/categorias', label: 'Categorias', description: 'Organize receitas e despesas', Icon: Tags },
  { to: '/compartilhamento', label: 'Compartilhamento', description: 'Quem vê suas finanças', Icon: Users },
]

/** Atalhos para as telas que não cabem na barra de navegação. */
export default function MorePage() {
  return (
    <section>
      <PageHeader title="Mais" />
      <Card>
        <ul className="divide-y divide-slate-100">
          {MORE_ITEMS.map(({ to, label, description, Icon }) => (
            <li key={to}>
              <Link to={to} className="flex items-center gap-3 px-4 py-3.5 hover:bg-slate-50">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-700">
                  <Icon aria-hidden="true" size={20} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">{label}</span>
                  <span className="block text-xs text-slate-500">{description}</span>
                </span>
                <ChevronRight aria-hidden="true" size={18} className="text-slate-400" />
              </Link>
            </li>
          ))}
        </ul>
      </Card>
    </section>
  )
}
