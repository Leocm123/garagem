import { describe, expect, it } from 'vitest'

import {
  mesAnterior,
  mesDaData,
  mesDeHoje,
  mesSeguinte,
  mesesAte,
  noMes,
} from '@/dominio/periodo'

/** Mês calendário, o único período de análise do app (seção 2). */
describe('navegação de mês', () => {
  it('anda para trás e para frente, virando o ano', () => {
    expect(mesAnterior('2026-08')).toBe('2026-07')
    expect(mesAnterior('2026-01')).toBe('2025-12')
    expect(mesSeguinte('2026-08')).toBe('2026-09')
    expect(mesSeguinte('2026-12')).toBe('2027-01')
  })

  it('o mês de hoje vem do fuso da casa', () => {
    // 02:30 UTC do dia 1º ainda é dia 31 do mês anterior em São Paulo.
    expect(mesDeHoje(new Date('2026-09-01T02:30:00.000Z'))).toBe('2026-08')
    expect(mesDeHoje(new Date('2026-09-01T03:30:00.000Z'))).toBe('2026-09')
  })

  it('extrai o mês da data', () => {
    expect(mesDaData('2026-08-16')).toBe('2026-08')
  })
})

describe('mesesAte', () => {
  it('devolve a série do gráfico da 6.4, do mais antigo para o mais novo', () => {
    expect(mesesAte('2026-08', 6)).toEqual([
      '2026-03',
      '2026-04',
      '2026-05',
      '2026-06',
      '2026-07',
      '2026-08',
    ])
  })

  it('atravessa a virada do ano', () => {
    expect(mesesAte('2026-02', 3)).toEqual(['2025-12', '2026-01', '2026-02'])
  })
})

describe('noMes', () => {
  const registros = [
    { data: '2026-07-31' },
    { data: '2026-08-01' },
    { data: '2026-08-31' },
    { data: '2026-09-01' },
  ]

  it('pega o mês inteiro e nada além dele', () => {
    expect(noMes(registros, '2026-08')).toEqual([
      { data: '2026-08-01' },
      { data: '2026-08-31' },
    ])
  })

  it('mês sem registro é lista vazia, não erro', () => {
    expect(noMes(registros, '2026-01')).toEqual([])
  })
})
