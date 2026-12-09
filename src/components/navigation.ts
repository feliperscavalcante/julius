import {
  ArrowLeftRight,
  BarChart3,
  CalendarDays,
  CreditCard,
  History,
  House,
  Landmark,
  Palette,
  PiggyBank,
  Tags,
  Target,
  Users,
  type LucideIcon,
} from 'lucide-react'

export interface NavItem {
  to: string
  label: string
  Icon: LucideIcon
  /** true: só fica ativo na rota exata (ex.: "/") */
  end?: boolean
  /** Some quando estou vendo as finanças de outra pessoa */
  ownOnly?: boolean
}

export interface NavSection {
  title?: string
  items: NavItem[]
}

/** Estrutura do menu lateral (celular e computador). */
export const NAV_SECTIONS: NavSection[] = [
  {
    items: [
      { to: '/', label: 'Resumo', Icon: House, end: true },
      { to: '/lancamentos', label: 'Lançamentos', Icon: ArrowLeftRight },
      { to: '/contas', label: 'Contas', Icon: Landmark },
      { to: '/cartoes', label: 'Cartões de crédito', Icon: CreditCard },
    ],
  },
  {
    title: 'Planejar',
    items: [
      { to: '/orcamentos', label: 'Orçamentos', Icon: PiggyBank },
      { to: '/objetivos', label: 'Objetivos', Icon: Target },
      { to: '/calendario', label: 'Calendário', Icon: CalendarDays },
    ],
  },
  {
    title: 'Analisar',
    items: [
      { to: '/relatorios', label: 'Relatórios', Icon: BarChart3 },
      { to: '/categorias', label: 'Categorias', Icon: Tags },
    ],
  },
  {
    title: 'Conta',
    items: [
      { to: '/compartilhamento', label: 'Compartilhamento', Icon: Users, ownOnly: true },
      { to: '/restauracao', label: 'Pontos de restauração', Icon: History, ownOnly: true },
      { to: '/preferencias', label: 'Preferências', Icon: Palette },
    ],
  },
]
