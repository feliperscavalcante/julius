import { ChevronDown, FileSpreadsheet, FileText, Printer } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useFeedback } from '../../components/feedback/FeedbackContext'
import {
  Alert,
  Button,
  Card,
  EmptyState,
  ListSkeleton,
  PageHeader,
  SegmentedControl,
  SelectField,
  TextField,
} from '../../components/ui'
import { formatMonth, formatShortDate, todayIso } from '../../lib/dates'
import { dbErrorMessage } from '../../lib/dbErrors'
import { formatCents } from '../../lib/money'
import type { CategoryKind, Transaction } from '../../types/database'
import { useAccounts } from '../accounts/api'
import { useCardInvoices, useCards } from '../cards/api'
import { INVOICE_STATUS_LABELS } from '../cards/invoice'
import { StatusBadge } from '../cards/StatusBadge'
import { useCategories } from '../categories/api'
import IncomeExpenseChart from '../dashboard/IncomeExpenseChart'
import { useDataOwner } from '../sharing/DataOwnerContext'
import { useAccountTransactionsUntil, useReportTransactions } from './api'
import { downloadCsv, downloadXlsx, fileNameFor, type ExportTable } from './exportTable'
import {
  accountStatement,
  categoryReport,
  invoiceHistory,
  monthlyReport,
  PERIOD_LABELS,
  periodFor,
  type Period,
  type PeriodPreset,
  paidDate,
} from './reports'

type Tab = 'categories' | 'monthly' | 'statement' | 'invoices'

const TAB_OPTIONS: { value: Tab; label: string }[] = [
  { value: 'categories', label: 'Categorias' },
  { value: 'monthly', label: 'Mensal' },
  { value: 'statement', label: 'Extrato' },
  { value: 'invoices', label: 'Faturas' },
]

const TAB_TITLES: Record<Tab, string> = {
  categories: 'Por categoria',
  monthly: 'Receitas e despesas por mês',
  statement: 'Extrato',
  invoices: 'Histórico de faturas',
}

export default function ReportsPage() {
  const today = todayIso()
  const { readOnly, ownerName } = useDataOwner()
  const { toast } = useFeedback()
  const [tab, setTab] = useState<Tab>('categories')
  const [preset, setPreset] = useState<PeriodPreset>('this_month')
  const [custom, setCustom] = useState<Period>(() => periodFor('this_month', today))
  const [kind, setKind] = useState<CategoryKind>('expense')
  const [source, setSource] = useState('')
  const [exporting, setExporting] = useState(false)

  const period = preset === 'custom' ? custom : periodFor(preset, today)
  const periodLabel = `${formatShortDate(period.from)} a ${formatShortDate(period.to)}`

  const accounts = useAccounts()
  const cards = useCards()
  const categories = useCategories()
  const invoices = useCardInvoices()
  const tx = useReportTransactions(period.from, period.to)

  const activeAccounts = (accounts.data ?? []).filter((a) => !a.archived)
  const activeCards = (cards.data ?? []).filter((c) => !c.archived)
  const defaultSource = activeAccounts[0]
    ? `acc:${activeAccounts[0].id}`
    : activeCards[0]
      ? `card:${activeCards[0].id}`
      : ''
  const chosenSource = source || defaultSource
  const [sourceType, sourceId] = chosenSource.split(':')
  const account = sourceType === 'acc' ? (accounts.data ?? []).find((a) => a.id === sourceId) : undefined
  const card =
    tab === 'invoices'
      ? (cards.data ?? []).find((c) => c.id === (sourceType === 'card' ? sourceId : activeCards[0]?.id))
      : sourceType === 'card'
        ? (cards.data ?? []).find((c) => c.id === sourceId)
        : undefined
  const accountTx = useAccountTransactionsUntil(tab === 'statement' && account ? account.id : '', period.to)
  const categoryById = useMemo(() => new Map((categories.data ?? []).map((c) => [c.id, c])), [categories.data])

  // ---------------- Cálculos ----------------
  const catReport = useMemo(
    () => categoryReport(tx.data ?? [], categories.data ?? [], kind, period),
    [tx.data, categories.data, kind, period],
  )
  const monthly = useMemo(() => monthlyReport(tx.data ?? [], period), [tx.data, period])
  const statement = useMemo(
    () => (account ? accountStatement(accountTx.data ?? [], account, period) : null),
    [account, accountTx.data, period],
  )
  const cardRows = useMemo(
    () =>
      card
        ? (tx.data ?? [])
            .filter((t) => t.credit_card_id === card.id && (t.kind === 'expense' || t.kind === 'income'))
            .sort((a, b) => a.date.localeCompare(b.date))
        : [],
    [card, tx.data],
  )
  const invoiceRows = useMemo(
    () => (card ? invoiceHistory(invoices.data ?? [], card, period, today) : []),
    [card, invoices.data, period, today],
  )

  // ---------------- Tabela para exportar ----------------
  const exportTable: ExportTable | null = useMemo(() => {
    const subtitle = `${readOnly ? `Finanças de ${ownerName} · ` : ''}Período: ${periodLabel}`
    if (tab === 'categories') {
      const title = kind === 'expense' ? 'Despesas por categoria' : 'Receitas por categoria'
      return {
        title,
        subtitle,
        columns: [
          { label: 'Categoria', type: 'text' },
          { label: 'Subcategoria', type: 'text' },
          { label: 'Lançamentos', type: 'integer', width: 12 },
          { label: 'Valor (R$)', type: 'money' },
          { label: '% do total', type: 'percent', width: 11 },
        ],
        rows: catReport.rows.flatMap((r) =>
          r.children.length
            ? r.children.map((c) => [r.name, c.name, c.count, c.amount_cents, c.percent])
            : [[r.name, '', r.count, r.amount_cents, r.percent]],
        ),
        footer: ['Total', '', null, catReport.total_cents, catReport.total_cents ? 100 : null],
      }
    }
    if (tab === 'monthly') {
      return {
        title: 'Receitas e despesas por mês',
        subtitle,
        columns: [
          { label: 'Mês', type: 'text', width: 20 },
          { label: 'Receitas (R$)', type: 'money' },
          { label: 'Despesas (R$)', type: 'money' },
          { label: 'Resultado (R$)', type: 'money' },
          { label: 'Acumulado (R$)', type: 'money' },
        ],
        rows: monthly.map((m) => [
          formatMonth(m.month),
          m.income_cents,
          m.expense_cents,
          m.result_cents,
          m.accumulated_cents,
        ]),
        footer: [
          'Total',
          monthly.reduce((s, m) => s + m.income_cents, 0),
          monthly.reduce((s, m) => s + m.expense_cents, 0),
          monthly.reduce((s, m) => s + m.result_cents, 0),
          null,
        ],
      }
    }
    if (tab === 'statement' && account && statement) {
      return {
        title: `Extrato ${account.name}`,
        subtitle: `${subtitle} · Saldo inicial: ${formatCents(statement.opening_cents)}`,
        columns: [
          { label: 'Data', type: 'date', width: 12 },
          { label: 'Descrição', type: 'text' },
          { label: 'Categoria', type: 'text', width: 20 },
          { label: 'Valor (R$)', type: 'money' },
          { label: 'Saldo (R$)', type: 'money' },
          { label: 'Situação', type: 'text', width: 10 },
        ],
        rows: statement.rows.map((r) => [
          paidDate(r.transaction),
          r.transaction.description,
          categoryById.get(r.transaction.category_id ?? '')?.name ?? '',
          r.effect_cents,
          r.balance_cents,
          r.transaction.paid ? 'Pago' : 'Pendente',
        ]),
        footer: ['', 'Saldo final', '', null, statement.closing_cents, ''],
      }
    }
    if (tab === 'statement' && card) {
      const total = cardRows.reduce((s, t) => s + (t.kind === 'expense' ? t.amount_cents : -t.amount_cents), 0)
      return {
        title: `Compras ${card.name}`,
        subtitle,
        columns: [
          { label: 'Data', type: 'date', width: 12 },
          { label: 'Descrição', type: 'text' },
          { label: 'Categoria', type: 'text', width: 20 },
          { label: 'Fatura', type: 'text', width: 20 },
          { label: 'Valor (R$)', type: 'money' },
        ],
        rows: cardRows.map((t) => [
          t.date,
          t.description + (t.installment_total ? ` (${t.installment_number}/${t.installment_total})` : ''),
          categoryById.get(t.category_id ?? '')?.name ?? '',
          t.invoice_month ? formatMonth(t.invoice_month) : '',
          t.kind === 'expense' ? -t.amount_cents : t.amount_cents,
        ]),
        footer: ['', 'Total', '', '', -total],
      }
    }
    if (tab === 'invoices' && card) {
      return {
        title: `Faturas ${card.name}`,
        subtitle: `${readOnly ? `Finanças de ${ownerName} · ` : ''}Vencimentos de ${periodLabel}`,
        columns: [
          { label: 'Fatura', type: 'text', width: 20 },
          { label: 'Fechamento', type: 'date', width: 12 },
          { label: 'Vencimento', type: 'date', width: 12 },
          { label: 'Total (R$)', type: 'money' },
          { label: 'Pago (R$)', type: 'money' },
          { label: 'Falta (R$)', type: 'money' },
          { label: 'Situação', type: 'text', width: 12 },
        ],
        rows: invoiceRows.map((r) => [
          formatMonth(r.invoice_month),
          r.closing_date,
          r.due_date,
          r.total_cents,
          r.paid_cents,
          r.remaining_cents,
          INVOICE_STATUS_LABELS[r.status],
        ]),
        footer: [
          'Total',
          '',
          '',
          invoiceRows.reduce((s, r) => s + r.total_cents, 0),
          invoiceRows.reduce((s, r) => s + r.paid_cents, 0),
          invoiceRows.reduce((s, r) => s + r.remaining_cents, 0),
          '',
        ],
      }
    }
    return null
  }, [
    tab,
    kind,
    catReport,
    monthly,
    statement,
    account,
    card,
    cardRows,
    invoiceRows,
    categoryById,
    periodLabel,
    readOnly,
    ownerName,
  ])

  async function handleExport(format: 'csv' | 'xlsx') {
    if (!exportTable) return
    const name = fileNameFor(exportTable.title, period)
    try {
      setExporting(true)
      if (format === 'csv') downloadCsv(exportTable, name)
      else await downloadXlsx(exportTable, name)
      toast(format === 'csv' ? 'CSV baixado' : 'Planilha do Excel baixada')
    } catch {
      toast('Não foi possível gerar o arquivo. Tente de novo.', { tone: 'error' })
    } finally {
      setExporting(false)
    }
  }

  const loading = tx.isLoading || (tab === 'statement' && !!account && accountTx.isLoading)
  const error = tx.error || accountTx.error

  return (
    <section className="flex flex-col gap-4">
      <div className="print:hidden">
        <PageHeader title="Relatórios" />
      </div>

      {/* Cabeçalho que só aparece no PDF/impressão */}
      <div className="hidden print:block">
        <p className="text-sm text-slate-500">Julius · relatório gerado em {formatShortDate(today)}</p>
        <h1 className="text-2xl font-bold">{exportTable?.title ?? TAB_TITLES[tab]}</h1>
        <p className="text-sm text-slate-600">{exportTable?.subtitle}</p>
      </div>

      <div className="flex flex-col gap-3 print:hidden">
        <SegmentedControl label="Tipo de relatório" value={tab} options={TAB_OPTIONS} onChange={setTab} />

        <Card className="grid gap-3 p-4 sm:grid-cols-2">
          <SelectField
            id="report-period"
            label={tab === 'invoices' ? 'Faturas que vencem em' : 'Período'}
            value={preset}
            onChange={(e) => setPreset(e.target.value as PeriodPreset)}
          >
            {Object.entries(PERIOD_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </SelectField>

          {tab === 'categories' && (
            <div className="flex flex-col gap-1.5">
              <span className="text-sm font-medium text-slate-700">Mostrar</span>
              <SegmentedControl
                label="Despesas ou receitas"
                value={kind}
                onChange={setKind}
                options={[
                  { value: 'expense', label: 'Despesas' },
                  { value: 'income', label: 'Receitas' },
                ]}
              />
            </div>
          )}

          {(tab === 'statement' || tab === 'invoices') && (
            <SelectField
              id="report-source"
              label={tab === 'invoices' ? 'Cartão' : 'Conta ou cartão'}
              value={tab === 'invoices' ? (card ? `card:${card.id}` : '') : chosenSource}
              onChange={(e) => setSource(e.target.value)}
            >
              {tab === 'statement' &&
                activeAccounts.map((a) => (
                  <option key={a.id} value={`acc:${a.id}`}>
                    🏦 {a.name}
                  </option>
                ))}
              {activeCards.map((c) => (
                <option key={c.id} value={`card:${c.id}`}>
                  💳 {c.name}
                </option>
              ))}
            </SelectField>
          )}

          {preset === 'custom' && (
            <div className="grid grid-cols-2 gap-3 sm:col-span-2">
              <TextField
                id="report-from"
                label="De"
                type="date"
                value={custom.from}
                onChange={(e) => setCustom((p) => ({ ...p, from: e.target.value }))}
              />
              <TextField
                id="report-to"
                label="Até"
                type="date"
                value={custom.to}
                onChange={(e) => setCustom((p) => ({ ...p, to: e.target.value }))}
              />
            </div>
          )}
        </Card>

        <p className="text-sm text-slate-600">
          {tab === 'invoices' ? 'Vencimentos de' : 'Período:'} <strong>{periodLabel}</strong>
        </p>
        <div className="grid grid-cols-3 gap-2">
          <Button
            variant="secondary"
            className="h-9"
            disabled={!exportTable || exporting}
            onClick={() => void handleExport('csv')}
          >
            <FileText aria-hidden="true" size={16} className="mr-1.5" />
            CSV
          </Button>
          <Button
            variant="secondary"
            className="h-9"
            disabled={!exportTable || exporting}
            onClick={() => void handleExport('xlsx')}
          >
            <FileSpreadsheet aria-hidden="true" size={16} className="mr-1.5" />
            Excel
          </Button>
          <Button variant="secondary" className="h-10" disabled={!exportTable} onClick={() => window.print()}>
            <Printer aria-hidden="true" size={16} className="mr-1.5" />
            PDF
          </Button>
        </div>
        <p className="-mt-1 text-xs text-slate-500">
          PDF: na janela de impressão, escolha <strong>Salvar como PDF</strong> como destino.
        </p>
      </div>

      {preset === 'custom' && custom.from > custom.to ? (
        <Alert tone="error">A data inicial precisa ser anterior à final.</Alert>
      ) : loading ? (
        <ListSkeleton rows={4} />
      ) : error ? (
        <Alert tone="error">{dbErrorMessage(error)}</Alert>
      ) : tab === 'categories' ? (
        <CategoriesReport report={catReport} kind={kind} />
      ) : tab === 'monthly' ? (
        <MonthlyReportView rows={monthly} />
      ) : tab === 'statement' ? (
        account && statement ? (
          <StatementView statement={statement} categoryName={(id) => categoryById.get(id ?? '')?.name ?? ''} />
        ) : card ? (
          <CardPurchasesView rows={cardRows} categoryName={(id) => categoryById.get(id ?? '')?.name ?? ''} />
        ) : (
          <EmptyState title="Cadastre uma conta ou cartão para ver o extrato" />
        )
      ) : card ? (
        <InvoicesView rows={invoiceRows} />
      ) : (
        <EmptyState title="Nenhum cartão cadastrado" />
      )}
    </section>
  )
}

/* ---------------------------------------------------------------------- */

function CategoriesReport({ report, kind }: { report: ReturnType<typeof categoryReport>; kind: CategoryKind }) {
  if (report.rows.length === 0)
    return <EmptyState title={`Nenhuma ${kind === 'expense' ? 'despesa' : 'receita'} no período`} />
  const max = Math.max(...report.rows.map((r) => r.amount_cents), 1)
  return (
    <Card className="p-4 print:shadow-none print:ring-0">
      <div className="mb-3 flex items-baseline justify-between">
        <p className="text-sm text-slate-600">Total de {kind === 'expense' ? 'despesas' : 'receitas'}</p>
        <p className="text-xl font-bold tabular-nums">{formatCents(report.total_cents)}</p>
      </div>
      <ul className="flex flex-col gap-3">
        {report.rows.map((r) => (
          <li key={r.id ?? 'sem'}>
            <details className="group" open={false}>
              <summary className={`list-none ${r.children.length ? 'cursor-pointer' : ''}`}>
                <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
                  <span className="flex min-w-0 items-center gap-1 truncate">
                    {r.children.length > 0 && (
                      <ChevronDown aria-hidden="true" size={14} className="shrink-0 transition group-open:rotate-180" />
                    )}
                    {r.icon && <span aria-hidden="true">{r.icon}</span>} {r.name}
                    <span className="text-xs text-slate-400">({r.count})</span>
                  </span>
                  <span className="shrink-0 tabular-nums">
                    <strong>{formatCents(r.amount_cents)}</strong>
                    <span className="ml-1.5 text-xs text-slate-500">{r.percent.toFixed(1).replace('.', ',')}%</span>
                  </span>
                </div>
                <div className="h-2 rounded-full bg-slate-100" aria-hidden="true">
                  <div
                    className="h-full rounded-full bg-brand-700"
                    style={{ width: `${(r.amount_cents / max) * 100}%` }}
                  />
                </div>
              </summary>
              {r.children.length > 0 && (
                <ul className="mt-2 ml-5 flex flex-col gap-1 border-l border-slate-200 pl-3 text-sm">
                  {r.children.map((c) => (
                    <li key={c.id} className="flex justify-between gap-3">
                      <span className="truncate text-slate-700">
                        {c.name} <span className="text-xs text-slate-400">({c.count})</span>
                      </span>
                      <span className="shrink-0 tabular-nums">{formatCents(c.amount_cents)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </details>
          </li>
        ))}
      </ul>
    </Card>
  )
}

function MonthlyReportView({ rows }: { rows: ReturnType<typeof monthlyReport> }) {
  const totals = rows.reduce((s, r) => ({ income: s.income + r.income_cents, expense: s.expense + r.expense_cents }), {
    income: 0,
    expense: 0,
  })
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-3 gap-2">
        <Stat label="Receitas" value={totals.income} tone="text-emerald-600" />
        <Stat label="Despesas" value={totals.expense} tone="text-red-600" />
        <Stat
          label="Resultado"
          value={totals.income - totals.expense}
          tone={totals.income < totals.expense ? 'text-red-600' : ''}
        />
      </div>
      {rows.length > 1 && (
        <Card className="p-4 print:hidden">
          <IncomeExpenseChart data={rows} />
        </Card>
      )}
      <Card className="overflow-x-auto print:shadow-none print:ring-0">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-slate-500">
              <th className="px-4 py-2 font-medium">Mês</th>
              <th className="px-2 py-2 text-right font-medium">Receitas</th>
              <th className="px-2 py-2 text-right font-medium">Despesas</th>
              <th className="px-2 py-2 text-right font-medium">Resultado</th>
              <th className="px-4 py-2 text-right font-medium">Acumulado</th>
            </tr>
          </thead>
          <tbody className="tabular-nums">
            {rows.map((r) => (
              <tr key={r.month} className="border-t border-slate-100">
                <td className="px-4 py-2 whitespace-nowrap">{formatMonth(r.month)}</td>
                <td className="px-2 py-2 text-right">{formatCents(r.income_cents)}</td>
                <td className="px-2 py-2 text-right">{formatCents(r.expense_cents)}</td>
                <td className={`px-2 py-2 text-right font-semibold ${r.result_cents < 0 ? 'text-red-600' : ''}`}>
                  {formatCents(r.result_cents)}
                </td>
                <td className={`px-4 py-2 text-right ${r.accumulated_cents < 0 ? 'text-red-600' : ''}`}>
                  {formatCents(r.accumulated_cents)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  )
}

function StatementView({
  statement,
  categoryName,
}: {
  statement: NonNullable<ReturnType<typeof accountStatement>>
  categoryName: (id: string | null) => string
}) {
  return (
    <Card className="overflow-x-auto print:shadow-none print:ring-0">
      <table className="w-full table-fixed text-sm sm:table-auto">
        <thead>
          <tr className="text-left text-xs text-slate-500">
            <th className="px-4 py-2 font-medium">Lançamento</th>
            <th className="w-28 px-2 py-2 text-right font-medium sm:w-auto">Valor</th>
            <th className="w-28 px-4 py-2 text-right font-medium sm:w-auto">Saldo</th>
          </tr>
        </thead>
        <tbody className="tabular-nums">
          <tr className="border-t border-slate-100 bg-slate-50">
            <td className="px-4 py-2" colSpan={2}>
              Saldo inicial
            </td>
            <td className="px-4 py-2 text-right font-semibold">{formatCents(statement.opening_cents)}</td>
          </tr>
          {statement.rows.map((r) => (
            <tr
              key={r.transaction.id}
              className={`border-t border-slate-100 ${r.transaction.paid ? '' : 'text-slate-400'}`}
            >
              <td className="max-w-0 px-4 py-2">
                <span className="block truncate">{r.transaction.description}</span>
                <span className="block truncate text-xs text-slate-500">
                  {formatShortDate(paidDate(r.transaction)).slice(0, 5)}
                  {categoryName(r.transaction.category_id) && ` · ${categoryName(r.transaction.category_id)}`}
                  {!r.transaction.paid && ' · pendente'}
                </span>
              </td>
              <td className={`px-2 py-2 text-right whitespace-nowrap ${r.effect_cents > 0 ? 'text-emerald-600' : ''}`}>
                {formatCents(r.effect_cents)}
              </td>
              <td className="px-4 py-2 text-right whitespace-nowrap">{formatCents(r.balance_cents)}</td>
            </tr>
          ))}
          <tr className="border-t border-slate-200 bg-slate-50 font-semibold">
            <td className="px-4 py-2" colSpan={2}>
              Saldo final
            </td>
            <td className="px-4 py-2 text-right">{formatCents(statement.closing_cents)}</td>
          </tr>
        </tbody>
      </table>
    </Card>
  )
}

function CardPurchasesView({
  rows,
  categoryName,
}: {
  rows: Transaction[]
  categoryName: (id: string | null) => string
}) {
  if (rows.length === 0) return <EmptyState title="Nenhuma compra no período" />
  const total = rows.reduce((s, t) => s + (t.kind === 'expense' ? t.amount_cents : -t.amount_cents), 0)
  return (
    <Card className="overflow-x-auto print:shadow-none print:ring-0">
      <table className="w-full table-fixed text-sm sm:table-auto">
        <thead>
          <tr className="text-left text-xs text-slate-500">
            <th className="px-4 py-2 font-medium">Compra</th>
            <th className="w-32 px-4 py-2 text-right font-medium">Valor</th>
          </tr>
        </thead>
        <tbody className="tabular-nums">
          {rows.map((t) => (
            <tr key={t.id} className="border-t border-slate-100">
              <td className="max-w-0 px-4 py-2">
                <span className="block truncate">
                  {t.description}
                  {t.installment_total ? ` (${t.installment_number}/${t.installment_total})` : ''}
                </span>
                <span className="block truncate text-xs text-slate-500">
                  {formatShortDate(t.date).slice(0, 5)}
                  {categoryName(t.category_id) && ` · ${categoryName(t.category_id)}`}
                  {t.invoice_month ? ` · fatura ${formatMonth(t.invoice_month).toLowerCase()}` : ''}
                </span>
              </td>
              <td className={`px-4 py-2 text-right whitespace-nowrap ${t.kind === 'income' ? 'text-emerald-600' : ''}`}>
                {t.kind === 'income' ? '+ ' : ''}
                {formatCents(t.amount_cents)}
              </td>
            </tr>
          ))}
          <tr className="border-t border-slate-200 bg-slate-50 font-semibold">
            <td className="px-4 py-2">Total</td>
            <td className="px-4 py-2 text-right">{formatCents(total)}</td>
          </tr>
        </tbody>
      </table>
    </Card>
  )
}

function InvoicesView({ rows }: { rows: ReturnType<typeof invoiceHistory> }) {
  if (rows.length === 0) return <EmptyState title="Nenhuma fatura com vencimento no período" />
  return (
    <Card className="overflow-x-auto print:shadow-none print:ring-0">
      <table className="w-full table-fixed text-sm sm:table-auto">
        <thead>
          <tr className="text-left text-xs text-slate-500">
            <th className="px-4 py-2 font-medium">Fatura</th>
            <th className="w-28 px-2 py-2 text-right font-medium sm:w-auto">Total</th>
            <th className="w-28 px-4 py-2 text-right font-medium sm:w-auto">Falta</th>
          </tr>
        </thead>
        <tbody className="tabular-nums">
          {rows.map((r) => (
            <tr key={r.invoice_month} className="border-t border-slate-100">
              <td className="px-4 py-2">
                <span className="block whitespace-nowrap">{formatMonth(r.invoice_month)}</span>
                <span className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                  vence {formatShortDate(r.due_date)} <StatusBadge status={r.status} />
                </span>
              </td>
              <td className="px-2 py-2 text-right whitespace-nowrap">{formatCents(r.total_cents)}</td>
              <td className={`px-4 py-2 text-right whitespace-nowrap ${r.remaining_cents > 0 ? 'text-red-600' : ''}`}>
                {formatCents(r.remaining_cents)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  )
}

function Stat({ label, value, tone }: { label: string; value: number; tone: string }) {
  return (
    <Card className="p-3 print:shadow-none">
      <p className="text-xs text-slate-500">{label}</p>
      <p className={`truncate text-sm font-bold tabular-nums sm:text-base ${tone}`}>{formatCents(value)}</p>
    </Card>
  )
}
