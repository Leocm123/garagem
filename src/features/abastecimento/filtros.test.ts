import { describe, expect, it } from 'vitest'

import { aplicarFiltros, SEM_FILTRO } from '@/features/abastecimento/filtros'
import {
  ABASTECIMENTOS_ATIVOS,
  ID_CIVIC,
  ID_MAE,
  ID_POSTO_SHELL,
} from '@/dominio/fixtures/frota'

/** Os cinco filtros da 6.7. */
describe('aplicarFiltros', () => {
  it('sem filtro, devolve tudo', () => {
    expect(aplicarFiltros(ABASTECIMENTOS_ATIVOS, SEM_FILTRO)).toHaveLength(
      ABASTECIMENTOS_ATIVOS.length,
    )
  })

  it('filtra por veículo', () => {
    const civic = aplicarFiltros(ABASTECIMENTOS_ATIVOS, {
      ...SEM_FILTRO,
      veiculoId: ID_CIVIC,
    })

    expect(civic).toHaveLength(6)
    expect(civic.every((linha) => linha.veiculo_id === ID_CIVIC)).toBe(true)
  })

  it('filtra por quem pagou, não por quem registrou', () => {
    const daMae = aplicarFiltros(ABASTECIMENTOS_ATIVOS, {
      ...SEM_FILTRO,
      pessoaId: ID_MAE,
    })

    expect(daMae.every((linha) => linha.pagante_id === ID_MAE)).toBe(true)
  })

  it('filtra por posto e por combustível', () => {
    const shell = aplicarFiltros(ABASTECIMENTOS_ATIVOS, {
      ...SEM_FILTRO,
      postoId: ID_POSTO_SHELL,
    })
    const etanol = aplicarFiltros(ABASTECIMENTOS_ATIVOS, {
      ...SEM_FILTRO,
      combustivel: 'etanol',
    })

    expect(shell.every((linha) => linha.posto_id === ID_POSTO_SHELL)).toBe(true)
    expect(etanol).toHaveLength(1)
  })

  it('o intervalo de datas inclui as duas pontas', () => {
    const julho = aplicarFiltros(ABASTECIMENTOS_ATIVOS, {
      ...SEM_FILTRO,
      de: '2026-07-04',
      ate: '2026-07-20',
    })

    expect(julho.map((linha) => linha.data).sort()).toEqual([
      '2026-07-04',
      '2026-07-06',
      '2026-07-10',
      '2026-07-18',
      '2026-07-20',
    ])
  })

  it('combina filtros, e o conjunto vazio é resultado legítimo', () => {
    const nada = aplicarFiltros(ABASTECIMENTOS_ATIVOS, {
      ...SEM_FILTRO,
      veiculoId: ID_CIVIC,
      combustivel: 'diesel',
    })

    expect(nada).toEqual([])
  })
})
