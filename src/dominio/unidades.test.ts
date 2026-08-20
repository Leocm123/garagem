import { describe, expect, it } from 'vitest'

import { dividirArredondando, garantirInteiroSeguro } from '@/dominio/unidades'

/**
 * A regra única de arredondamento (4.5, 13.8). Todo cálculo de dinheiro,
 * litro, consumo e custo por km passa por aqui, então um erro nesta função é
 * um erro em todos eles ao mesmo tempo.
 */
describe('dividirArredondando', () => {
  it('arredonda meio para longe do zero, e não como o Math.round', () => {
    expect(dividirArredondando(5, 2)).toBe(3)
    expect(dividirArredondando(-5, 2)).toBe(-3)
    expect(dividirArredondando(5, -2)).toBe(-3)
    expect(dividirArredondando(-5, -2)).toBe(3)

    // O caso que separa esta regra da do Math.round, que levaria -1/2 para 0.
    expect(dividirArredondando(1, 2)).toBe(1)
    expect(dividirArredondando(-1, 2)).toBe(-1)
  })

  it('não mexe em divisão exata', () => {
    expect(dividirArredondando(4, 2)).toBe(2)
    expect(dividirArredondando(0, 7)).toBe(0)
    expect(dividirArredondando(10_000_000_000_000, 1_000_000)).toBe(10_000_000)
  })

  it('arredonda para baixo abaixo da metade e para cima acima', () => {
    expect(dividirArredondando(3, 2)).toBe(2)
    expect(dividirArredondando(14, 5)).toBe(3)
    expect(dividirArredondando(16, 5)).toBe(3)
    expect(dividirArredondando(17, 5)).toBe(3)
    expect(dividirArredondando(18, 5)).toBe(4)
  })

  it('acerta os dividendos grandes que o consumo produz', () => {
    // 530 km em 45 litros, o terceiro intervalo do Civic das fixtures.
    expect(dividirArredondando(530_000_000, 45_000)).toBe(11_778)
    // O maior dividendo possível do consumo: odômetro no teto da 4.5.
    expect(dividirArredondando(9_999_999 * 1_000_000, 99_999_999)).toBe(100_000)
  })

  it('recusa float, que é o que a convenção 13.8 proíbe', () => {
    expect(() => dividirArredondando(1.5, 2)).toThrow(RangeError)
    expect(() => dividirArredondando(3, 1.5)).toThrow(RangeError)
    expect(() => dividirArredondando(Number.NaN, 2)).toThrow(RangeError)
  })

  it('recusa divisor zero em vez de devolver Infinity', () => {
    expect(() => dividirArredondando(10, 0)).toThrow(RangeError)
  })

  it('recusa número acima do inteiro seguro', () => {
    expect(() => dividirArredondando(Number.MAX_SAFE_INTEGER + 2, 2)).toThrow(
      RangeError,
    )
    expect(dividirArredondando(Number.MAX_SAFE_INTEGER, 1)).toBe(
      Number.MAX_SAFE_INTEGER,
    )
  })
})

describe('garantirInteiroSeguro', () => {
  it('diz qual argumento estava errado', () => {
    expect(() => garantirInteiroSeguro(0.5, 'centavos')).toThrow(/centavos/)
  })
})
