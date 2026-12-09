import { describe, expect, it } from 'vitest'
import { backupSummary, BackupFileError, parseBackupFile } from './backupFile'

const valid = {
  app: 'julius',
  version: 1,
  label: 'x',
  accounts: [{}],
  categories: [{}, {}],
  credit_cards: [],
  transactions: [{}, {}, {}],
  goals: [],
}

describe('parseBackupFile', () => {
  it('aceita um backup válido e remove os campos de arquivo', () => {
    const data = parseBackupFile(JSON.stringify(valid))
    expect(data).not.toHaveProperty('app')
    expect(data).not.toHaveProperty('label')
    expect(backupSummary(data)).toEqual({ accounts: 1, cards: 0, transactions: 3, goals: 0 })
  })

  it.each([
    ['não é JSON', 'abc'],
    ['outro app', JSON.stringify({ ...valid, app: 'outro' })],
    ['versão futura', JSON.stringify({ ...valid, version: 2 })],
    ['incompleto', JSON.stringify({ ...valid, transactions: undefined })],
  ])('rejeita: %s', (_, text) => {
    expect(() => parseBackupFile(text)).toThrow(BackupFileError)
  })
})
