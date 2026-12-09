import { BarChart3, Tags, Target, Users, type LucideIcon } from 'lucide-react'

/** Telas reunidas na aba "Mais" da navegação. */
export const MORE_ITEMS: { to: string; label: string; description: string; Icon: LucideIcon }[] = [
  { to: '/objetivos', label: 'Objetivos', description: 'Metas e quanto guardar por mês', Icon: Target },
  { to: '/relatorios', label: 'Relatórios', description: 'Análises por período e exportação', Icon: BarChart3 },
  { to: '/categorias', label: 'Categorias', description: 'Organize receitas e despesas', Icon: Tags },
  { to: '/compartilhamento', label: 'Compartilhamento', description: 'Quem vê suas finanças', Icon: Users },
]
