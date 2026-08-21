import { describe, expect, it } from 'vitest'

import { MESES_NA_EVOLUCAO, serieDeEvolucao } from '@/dominio/evolucao'
import { registro } from '@/dominio/registros-de-teste'

/**
 * O bloco 6 da 6.4, e principalmente a decisão de ele aparecer.
 *
 * A regra que estes casos sustentam é a do mínimo de dois meses com gasto. Ela
 * mora aqui e não na tela porque é decisão de "a métrica aparece?", e a 6.4
 * manda essa classe de decisão morar no domínio.
 */
describe('serieDeEvolucao', () => {
  it('devolve a janela inteira, do mais antigo para o mais novo', () => {
    const serie = serieDeEvolucao(
      [
        registro({ data: '2026-07-10', valor_total: 20_000 }),
        registro({ data: '2026-08-05', valor_total: 30_000 }),
      ],
      '2026-08',
    )

    expect(serie).not.toBeNull()
    expect(serie?.pontos.map((ponto) => ponto.mes)).toEqual([
      '2026-03',
      '2026-04',
      '2026-05',
      '2026-06',
      '2026-07',
      '2026-08',
    ])
    expect(serie?.pontos).toHaveLength(MESES_NA_EVOLUCAO)
  })

  it('soma o mês e deixa em zero os meses sem registro', () => {
    const serie = serieDeEvolucao(
      [
        registro({ data: '2026-07-10', valor_total: 20_000 }),
        registro({ data: '2026-07-20', valor_total: 5_000 }),
        registro({ data: '2026-08-05', valor_total: 30_000 }),
      ],
      '2026-08',
    )

    expect(serie?.pontos.map((ponto) => ponto.total)).toEqual([
      0, 0, 0, 0, 25_000, 30_000,
    ])
  })

  it('o maior da série é a escala, e é o rótulo que a 6.4 exibe', () => {
    const serie = serieDeEvolucao(
      [
        registro({ data: '2026-06-10', valor_total: 90_000 }),
        registro({ data: '2026-08-05', valor_total: 30_000 }),
      ],
      '2026-08',
    )

    expect(serie?.maior).toBe(90_000)
  })

  // O mínimo da 6.4: evolução é afirmação sobre mudança, e um ponto não tem
  // mudança para mostrar. Este é o caso que o uso real encontrou.
  it('não devolve série com um único mês com gasto', () => {
    expect(
      serieDeEvolucao([registro({ data: '2026-08-05', valor_total: 5_000 })], '2026-08'),
    ).toBeNull()
  })

  it('não devolve série quando a janela inteira está zerada', () => {
    expect(serieDeEvolucao([], '2026-08')).toBeNull()

    // Registro fora da janela não conta: seis meses até 2026-08 começam em
    // 2026-03, e janeiro está atrás disso.
    expect(
      serieDeEvolucao([registro({ data: '2026-01-05', valor_total: 5_000 })], '2026-08'),
    ).toBeNull()
  })

  it('dois meses com gasto bastam, mesmo não sendo vizinhos', () => {
    const serie = serieDeEvolucao(
      [
        registro({ data: '2026-03-05', valor_total: 5_000 }),
        registro({ data: '2026-08-05', valor_total: 5_000 }),
      ],
      '2026-08',
    )

    expect(serie).not.toBeNull()
    expect(serie?.pontos.filter((ponto) => ponto.total > 0)).toHaveLength(2)
  })

  // A janela é o que decide, não o histórico: um veículo que rodou muito no
  // ano passado e nada nos últimos seis meses não tem evolução para mostrar.
  it('conta só os meses da janela, não o histórico todo', () => {
    const registros = [
      registro({ data: '2025-11-05', valor_total: 5_000 }),
      registro({ data: '2025-12-05', valor_total: 5_000 }),
      registro({ data: '2026-08-05', valor_total: 5_000 }),
    ]

    expect(serieDeEvolucao(registros, '2026-08')).toBeNull()
    expect(serieDeEvolucao(registros, '2025-12')).not.toBeNull()
  })
})
