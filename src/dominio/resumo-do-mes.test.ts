import { describe, expect, it } from 'vitest'

import { resumoDoMes } from '@/dominio/resumo-do-mes'
import {
  ABASTECIMENTOS_ATIVOS,
  USUARIOS,
  VEICULOS,
} from '@/dominio/fixtures/frota'

/**
 * O texto da 9.1 é o contrato desta funcionalidade: ele vai ser colado num grupo
 * de WhatsApp para substituir o que hoje é digitado à mão. Por isso o teste é de
 * igualdade exata de string, com quebra de linha e tudo.
 */
describe('resumoDoMes', () => {
  it('gera o formato exato da 9.1', () => {
    const texto = resumoDoMes('2026-08', ABASTECIMENTOS_ATIVOS, VEICULOS, USUARIOS)

    expect(texto).toBe(
      [
        'Abastecimentos de agosto/2026',
        '',
        'Total: R$ 1.033,61 em 6 abastecimentos',
        '',
        'Hilux: R$ 454,33 (44%)',
        'Onix da mãe: R$ 306,62 (30%)',
        'Civic do pai: R$ 242,66 (23%)',
        'Biz da Ana: R$ 30,00 (3%)',
        '',
        'Quem pagou:',
        'Leonardo: R$ 517,32',
        'Mãe: R$ 306,62',
        'Pai: R$ 179,67',
        'Ana: R$ 30,00',
      ].join('\n'),
    )
  })

  it('ordena as duas listas por valor decrescente, cada uma por si', () => {
    const texto = resumoDoMes('2026-07', ABASTECIMENTOS_ATIVOS, VEICULOS, USUARIOS) ?? ''
    const [cabecalho, pessoas] = texto.split('Quem pagou:')

    const valoresDe = (bloco: string) =>
      bloco
        .split('\n')
        .filter((linha) => linha.includes('R$') && !linha.startsWith('Total'))
        .map((linha) => Number(linha.replace(/\D/g, '')))

    const veiculos = valoresDe(cabecalho)
    const quemPagou = valoresDe(pessoas)

    expect(veiculos.length).toBeGreaterThan(1)
    expect(quemPagou.length).toBeGreaterThan(1)
    expect(veiculos).toEqual([...veiculos].sort((a, b) => b - a))
    expect(quemPagou).toEqual([...quemPagou].sort((a, b) => b - a))
  })

  it('não cria linha de veículo sem gasto no mês', () => {
    const texto = resumoDoMes('2026-06', ABASTECIMENTOS_ATIVOS, VEICULOS, USUARIOS)

    // Em junho todos os quatro abasteceram; em agosto o Civic aparece e nenhum
    // veículo entra com R$ 0,00.
    expect(texto).toContain('Civic do pai')
    expect(texto).not.toContain('R$ 0,00')
  })

  it('mês sem abastecimento devolve null, não texto vazio', () => {
    expect(resumoDoMes('2026-01', ABASTECIMENTOS_ATIVOS, VEICULOS, USUARIOS)).toBeNull()
  })

  it('usa singular quando há um único abastecimento', () => {
    const umSo = ABASTECIMENTOS_ATIVOS.filter((linha) => linha.data === '2026-08-10')
    const texto = resumoDoMes('2026-08', umSo, VEICULOS, USUARIOS)

    expect(texto).toContain('em 1 abastecimento\n')
  })

  it('não conta o registro excluído (5.7)', () => {
    const comExcluido = resumoDoMes('2026-07', ABASTECIMENTOS_ATIVOS, VEICULOS, USUARIOS)
    expect(comExcluido).toContain('Total: R$ 972,50')
  })
})
