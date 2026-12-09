import { BarChart3, History, Palette, Tags, Target, Users, type LucideIcon } from 'lucide-react'

/** Telas reunidas na aba "Mais" da navegação. */
export const MORE_ITEMS: { to: string; label: string; description: string; Icon: LucideIcon }[] = [
  { to: '/objetivos', label: 'Objetivos', description: 'Metas e quanto guardar por mês', Icon: Target },
  { to: '/relatorios', label: 'Relatórios', description: 'Análises por período e exportação', Icon: BarChart3 },
  { to: '/categorias', label: 'Categorias', description: 'Organize receitas e despesas', Icon: Tags },
  { to: '/preferencias', label: 'Preferências', description: 'Tema, cor de destaque e privacidade', Icon: Palette },
  {
    to: '/restauracao',
    label: 'Pontos de restauração',
    description: 'Cópias dos seus dados para voltar atrás',
    Icon: History,
  },
  { to: '/compartilhamento', label: 'Compartilhamento', description: 'Quem vê suas finanças', Icon: Users },
]
