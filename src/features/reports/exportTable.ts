/**
 * Tabela neutra de relatório, usada para exportar CSV e Excel.
 * Valores: dinheiro em centavos, datas "YYYY-MM-DD", percentuais de 0 a 100.
 */
export type ColumnType = 'text' | 'money' | 'date' | 'percent' | 'integer'

export interface ExportColumn {
  label: string
  type: ColumnType
  /** Largura aproximada no Excel, em caracteres */
  width?: number
}

export type ExportCell = string | number | null

export interface ExportTable {
  /** Título do relatório (vira o nome da aba no Excel) */
  title: string
  /** Ex.: "Período: 01/12/2026 a 31/12/2026" */
  subtitle: string
  columns: ExportColumn[]
  rows: ExportCell[][]
  /** Linha de total opcional, no mesmo formato das linhas */
  footer?: ExportCell[]
}

function isoToBr(iso: string): string {
  const [y, m, d] = iso.split('-')
  return `${d}/${m}/${y}`
}

/** Formata uma célula para CSV no padrão brasileiro (vírgula decimal, sem milhar). */
export function csvCell(value: ExportCell, type: ColumnType): string {
  if (value === null || value === '') return ''
  let text: string
  if (type === 'money' && typeof value === 'number') text = (value / 100).toFixed(2).replace('.', ',')
  else if (type === 'percent' && typeof value === 'number') text = value.toFixed(1).replace('.', ',')
  else if (type === 'date' && typeof value === 'string') text = isoToBr(value)
  else text = String(value)
  return /[;"\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

/**
 * CSV que o Excel em português abre direto: separador ";" e BOM UTF-8
 * (sem o BOM, acentos aparecem quebrados no Excel).
 */
export function toCsv(table: ExportTable): string {
  const lines = [
    table.columns.map((c) => csvCell(c.label, 'text')).join(';'),
    ...table.rows.map((row) => row.map((v, i) => csvCell(v, table.columns[i].type)).join(';')),
  ]
  if (table.footer) lines.push(table.footer.map((v, i) => csvCell(v, table.columns[i].type)).join(';'))
  return '﻿' + lines.join('\r\n') + '\r\n'
}

/** Nome de arquivo seguro: "Despesas por categoria 2026-12" -> "julius-despesas-por-categoria-2026-12" */
export function fileNameFor(title: string, period: { from: string; to: string }): string {
  const slug = title
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
  return `julius-${slug}-${period.from}-a-${period.to}`
}

function triggerDownload(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function downloadCsv(table: ExportTable, baseName: string) {
  triggerDownload(new Blob([toCsv(table)], { type: 'text/csv;charset=utf-8' }), `${baseName}.csv`)
}

/** Gera o .xlsx no próprio navegador. A biblioteca só é baixada quando usada. */
export async function downloadXlsx(table: ExportTable, baseName: string) {
  const { default: writeXlsxFile } = await import('write-excel-file/browser')

  const toCell = (value: ExportCell, type: ColumnType, bold = false) => {
    if (value === null || value === '') return null
    const fontWeight = bold ? ('bold' as const) : undefined
    switch (type) {
      case 'money':
        return { value: Number(value) / 100, type: Number, format: '#,##0.00', fontWeight }
      case 'percent':
        return { value: Number(value) / 100, type: Number, format: '0.0%', fontWeight }
      case 'integer':
        return { value: Number(value), type: Number, fontWeight }
      case 'date': {
        const [y, m, d] = String(value).split('-').map(Number)
        return { value: new Date(Date.UTC(y, m - 1, d)), type: Date, format: 'dd/mm/yyyy', fontWeight }
      }
      default:
        return { value: String(value), type: String, fontWeight }
    }
  }

  const rows = [
    [{ value: table.title, type: String, fontWeight: 'bold' as const }],
    [{ value: table.subtitle, type: String }],
    [],
    table.columns.map((c) => ({ value: c.label, type: String, fontWeight: 'bold' as const })),
    ...table.rows.map((r) => r.map((v, i) => toCell(v, table.columns[i].type))),
    ...(table.footer ? [table.footer.map((v, i) => toCell(v, table.columns[i].type, true))] : []),
  ]

  const blob = await writeXlsxFile(rows as Parameters<typeof writeXlsxFile>[0], {
    sheet: table.title.slice(0, 31),
    columns: table.columns.map((c) => ({ width: c.width ?? (c.type === 'text' ? 32 : 14) })),
  }).toBlob()
  triggerDownload(blob, `${baseName}.xlsx`)
}
