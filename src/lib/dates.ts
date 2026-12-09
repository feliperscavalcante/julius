/**
 * Datas no formato do banco ("YYYY-MM-DD"), sempre no fuso local.
 * Evitamos `new Date("YYYY-MM-DD")`, que é interpretado em UTC e pode
 * voltar um dia no Brasil.
 */

function pad(n: number): string {
  return String(n).padStart(2, '0')
}

export function toIsoDate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function todayIso(): string {
  return toIsoDate(new Date())
}

export function parseIso(iso: string): { year: number; month: number; day: number } {
  const [year, month, day] = iso.split('-').map(Number)
  return { year, month, day }
}

export function daysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate()
}

/**
 * Soma meses mantendo o dia quando possível.
 * Se o mês de destino for mais curto, usa o último dia dele.
 * Ex.: 2027-01-31 + 1 mês = 2027-02-28.
 */
export function addMonths(iso: string, months: number): string {
  const { year, month, day } = parseIso(iso)
  const total = year * 12 + (month - 1) + months
  const y = Math.floor(total / 12)
  const m = (total % 12) + 1
  const d = Math.min(day, daysInMonth(y, m))
  return `${y}-${pad(m)}-${pad(d)}`
}

/** Soma dias a uma data. Ex.: 2026-12-30 + 3 = 2027-01-02 */
export function addDays(iso: string, days: number): string {
  const { year, month, day } = parseIso(iso)
  return toIsoDate(new Date(year, month - 1, day + days))
}

/** "2026-12-15" -> "2026-12-01" */
export function firstDayOfMonth(iso: string): string {
  const { year, month } = parseIso(iso)
  return `${year}-${pad(month)}-01`
}

/** "2026-12-15" -> "2026-12-31" */
export function lastDayOfMonth(iso: string): string {
  const { year, month } = parseIso(iso)
  return `${year}-${pad(month)}-${pad(daysInMonth(year, month))}`
}

const monthFormatter = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' })
const dayFormatter = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })
const shortFormatter = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' })

function toLocalDate(iso: string): Date {
  const { year, month, day } = parseIso(iso)
  return new Date(year, month - 1, day)
}

/** "2026-12-01" -> "Dezembro de 2026" */
export function formatMonth(iso: string): string {
  const text = monthFormatter.format(toLocalDate(iso))
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/** "2026-12-08" -> "Terça-feira, 8 de dezembro" */
export function formatDayHeading(iso: string): string {
  const text = dayFormatter.format(toLocalDate(iso))
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/** "2026-12-08" -> "08/12/2026" */
export function formatShortDate(iso: string): string {
  return shortFormatter.format(toLocalDate(iso))
}
