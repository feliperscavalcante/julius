import { useAccountBalances, useAccounts } from '../features/accounts/api'
import { useCardInvoices, useCards } from '../features/cards/api'
import { useCategories } from '../features/categories/api'
import { useGoals } from '../features/goals/api'
import { useMonthTransactions, useTransactionsRange } from '../features/transactions/api'
import { addMonths, firstDayOfMonth, lastDayOfMonth, todayIso } from './dates'

/**
 * Busca em paralelo, logo depois do login, os dados que quase toda tela usa.
 * Como as consultas ficam ativas no layout, trocar de aba mostra os dados
 * na hora, sem esperar a rede.
 */
export function usePrefetchCoreData() {
  useAccounts()
  useAccountBalances()
  useCategories()
  useCards()
  useCardInvoices()
  useGoals()
  const month = firstDayOfMonth(todayIso())
  useMonthTransactions(month)
  // Histórico do dashboard (mesma chave usada em DashboardPage)
  useTransactionsRange(addMonths(month, -5), lastDayOfMonth(month))
}
