import { describe, expect, it } from 'vitest'
import { csvCell, fileNameFor, toCsv, type ExportTable } from './exportTable'

describe('csvCell', () => {
  it('formata no padrão brasileiro', () => {
    expect(csvCell(123456, 'money')).toBe('1234,56')
    expect(csvCell(-550, 'money')).toBe('-5,50')
    expect(csvCell(12.345, 'percent')).toBe('12,3')
    expect(csvCell('2026-12-09', 'date')).toBe('09/12/2026')
    expect(csvCell(null, 'money')).toBe('')
  })

  it('protege textos com ponto e vírgula e aspas', () => {
    expect(csvCell('Pão; leite', 'text')).toBe('"Pão; leite"')
    expect(csvCell('Loja "X"', 'text')).toBe('"Loja ""X"""')
  })
})

describe('toCsv', () => {
  it('cabeçalho, linhas, total e BOM para o Excel', () => {
    const table: ExportTable = {
      title: 'Teste',
      subtitle: '',
      columns: [
        { label: 'Categoria', type: 'text' },
        { label: 'Valor', type: 'money' },
      ],
      rows: [['Mercado', 10050]],
      footer: ['Total', 10050],
    }
    expect(toCsv(table)).toBe('﻿Categoria;Valor\r\nMercado;100,50\r\nTotal;100,50\r\n')
  })
})

describe('fileNameFor', () => {
  it('sem acentos nem espaços', () => {
    expect(fileNameFor('Despesas por categoria', { from: '2026-12-01', to: '2026-12-31' })).toBe(
      'julius-despesas-por-categoria-2026-12-01-a-2026-12-31',
    )
  })
})
