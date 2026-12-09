import { INVOICE_STATUS_LABELS, type InvoiceStatus } from './invoice'

const STYLES: Record<InvoiceStatus, string> = {
  open: 'bg-sky-50 text-sky-700 ring-sky-200',
  closed: 'bg-amber-50 text-amber-700 ring-amber-200',
  paid: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  overdue: 'bg-red-50 text-red-700 ring-red-200',
  future: 'bg-slate-50 text-slate-600 ring-slate-200',
  empty: 'bg-slate-50 text-slate-500 ring-slate-200',
}

export function StatusBadge({ status }: { status: InvoiceStatus }) {
  return (
    <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ring-1 ${STYLES[status]}`}>
      {INVOICE_STATUS_LABELS[status]}
    </span>
  )
}
