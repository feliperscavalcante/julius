/** Formato do arquivo de backup baixado/importado (o mesmo de snapshots.data). */
export interface BackupData {
  version: 1
  created_at?: string
  accounts: unknown[]
  categories: unknown[]
  credit_cards: unknown[]
  transactions: unknown[]
  goals: unknown[]
  /** Desde a migração 7; arquivos antigos não têm */
  budgets?: unknown[]
}

export interface BackupFile extends BackupData {
  app: 'julius'
  label?: string
}

const LISTS = ['accounts', 'categories', 'credit_cards', 'transactions', 'goals'] as const

export class BackupFileError extends Error {}

/** Confere se o conteúdo é um backup do Julius que sabemos restaurar. */
export function parseBackupFile(text: string): BackupData {
  let json: unknown
  try {
    json = JSON.parse(text)
  } catch {
    throw new BackupFileError('O arquivo não é um JSON válido.')
  }
  const obj = json as Partial<BackupFile>
  if (!obj || typeof obj !== 'object' || obj.app !== 'julius')
    throw new BackupFileError('Este arquivo não é um backup do Julius.')
  if (obj.version !== 1) throw new BackupFileError('Versão de backup não suportada.')
  for (const key of LISTS) {
    if (!Array.isArray(obj[key])) throw new BackupFileError(`O backup está incompleto (faltam ${key}).`)
  }
  const { app: _app, label: _label, ...data } = obj as BackupFile
  return data
}

export function backupSummary(data: Pick<BackupData, (typeof LISTS)[number]>) {
  return {
    accounts: data.accounts.length,
    cards: data.credit_cards.length,
    transactions: data.transactions.length,
    goals: data.goals.length,
  }
}
