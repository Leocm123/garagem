import { describe, expect, it } from 'vitest'

import { custoPorKm, somarValores } from '@/dominio/custo'
import { cheio, parcial, registro } from '@/dominio/registros-de-teste'

/** Regra 5.4. */
describe('custoPorKm', () => {
  it('divide o gasto do período pela distância entre os extremos', () => {
    const resultado = custoPorKm([
      registro({ data: '2026-06-05', odometro: 84120, valor_total: 24618 }),
      registro({ data: '2026-06-20', odometro: 84480, valor_total: 17992 }),
    ])

    // R$ 426,10 em 360 km dá R$ 1,184/km, que a 8.5 exibe como R$ 1,18/km.
    expect(resultado).toBe(1184)
  })

  it('soma também o registro sem odômetro, que também rodou', () => {
    const comOdometroSo = custoPorKm([
      registro({ odometro: 84120, valor_total: 10000 }),
      registro({ odometro: 84620, valor_total: 10000 }),
    ])
    const comUmSemOdometro = custoPorKm([
      registro({ odometro: 84120, valor_total: 10000 }),
      registro({ odometro: null, valor_total: 5000 }),
      registro({ odometro: 84620, valor_total: 10000 }),
    ])

    expect(comOdometroSo).toBe(400) // R$ 200,00 / 500 km
    expect(comUmSemOdometro).toBe(500) // R$ 250,00 / 500 km
  })

  it('devolve null com um único registro de odômetro', () => {
    expect(
      custoPorKm([
        registro({ odometro: 84120, valor_total: 24618 }),
        registro({ odometro: null, valor_total: 17992 }),
        registro({ odometro: null, valor_total: 11898 }),
      ]),
    ).toBeNull()
  })

  it('devolve null sem nenhum registro de odômetro', () => {
    expect(custoPorKm([registro({ odometro: null })])).toBeNull()
  })

  it('devolve null sem nenhum registro', () => {
    expect(custoPorKm([])).toBeNull()
  })

  it('devolve null quando maior e menor odômetro são iguais', () => {
    // Sem isso a divisão por zero vazaria Infinity para a tela.
    expect(
      custoPorKm([
        registro({ odometro: 84120, valor_total: 10000 }),
        registro({ odometro: 84120, valor_total: 10000 }),
      ]),
    ).toBeNull()
  })

  it('usa os extremos, não o primeiro e o último em ordem de data', () => {
    const resultado = custoPorKm([
      registro({ data: '2026-06-05', odometro: 84620, valor_total: 10000 }),
      registro({ data: '2026-06-20', odometro: 84120, valor_total: 10000 }),
    ])

    // A 5.4 fala em maior menos menor odômetro, e não em último menos
    // primeiro: registro fora de ordem é legítimo (5.5 item 3).
    expect(resultado).toBe(400)
  })

  it('não depende de cheio nem de litros', () => {
    const resultado = custoPorKm([
      cheio('2026-06-05', 1000, null),
      parcial('2026-06-20', 1500, null),
    ])

    expect(resultado).toBe(400) // R$ 200,00 / 500 km
  })
})

describe('somarValores', () => {
  it('soma em inteiro, sem erro de arredondamento', () => {
    expect(somarValores([registro({ valor_total: 1 }), registro({ valor_total: 2 })])).toBe(3)
    expect(somarValores([])).toBe(0)
  })
})
