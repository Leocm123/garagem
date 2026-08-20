import { describe, expect, it } from 'vitest'

import { derivar, derivarLitros, derivarPrecoLitro } from '@/dominio/derivacao'

/** Regra 5.1, os quatro casos e a tolerância de 1%. */
describe('derivar', () => {
  it('com valor e litros, deriva o preço por litro (5.1.1)', () => {
    // R$ 246,18 em 41,732 L dá R$ 5,899/L.
    expect(derivar({ valor_total: 24618, litros: 41732, preco_litro: null })).toEqual({
      valor_total: 24618,
      litros: 41732,
      preco_litro: 5899,
      inconsistencia: null,
    })
  })

  it('com valor e preço, deriva os litros (5.1.2)', () => {
    // R$ 246,18 a R$ 5,899/L dá 41,732 L.
    expect(derivar({ valor_total: 24618, litros: null, preco_litro: 5899 })).toEqual({
      valor_total: 24618,
      litros: 41732,
      preco_litro: 5899,
      inconsistencia: null,
    })
  })

  it('com os três coerentes, respeita o que foi digitado (5.1.3)', () => {
    // Derivado seria 5000; o digitado 5040 diverge 0,8% e sobrevive intacto.
    expect(derivar({ valor_total: 10000, litros: 20000, preco_litro: 5040 })).toEqual({
      valor_total: 10000,
      litros: 20000,
      preco_litro: 5040,
      inconsistencia: null,
    })
  })

  it('com os três divergindo mais de 1%, prioriza valor e litros e avisa', () => {
    // Derivado 5000 contra 5100 digitado: 2% de divergência.
    expect(derivar({ valor_total: 10000, litros: 20000, preco_litro: 5100 })).toEqual({
      valor_total: 10000,
      litros: 20000,
      preco_litro: 5000,
      inconsistencia: {
        preco_litro_informado: 5100,
        preco_litro_derivado: 5000,
      },
    })
  })

  it('não avisa em divergência de exatamente 1%, que não é "maior que 1%"', () => {
    const acima = derivar({ valor_total: 10000, litros: 20000, preco_litro: 5051 })
    const exato = derivar({ valor_total: 10000, litros: 20000, preco_litro: 5050 })

    expect(exato.inconsistencia).toBeNull()
    expect(exato.preco_litro).toBe(5050)
    expect(acima.inconsistencia).not.toBeNull()
    expect(acima.preco_litro).toBe(5000)
  })

  it('avisa também quando o digitado é menor que o derivado', () => {
    const resultado = derivar({
      valor_total: 10000,
      litros: 20000,
      preco_litro: 4900,
    })

    expect(resultado.inconsistencia).toEqual({
      preco_litro_informado: 4900,
      preco_litro_derivado: 5000,
    })
  })

  it('sem litros e sem preço, deixa os dois nulos (5.1.4)', () => {
    expect(derivar({ valor_total: 10000, litros: null, preco_litro: null })).toEqual({
      valor_total: 10000,
      litros: null,
      preco_litro: null,
      inconsistencia: null,
    })
  })

  it('nunca devolve fração, em nenhum dos caminhos', () => {
    const casos = [
      { valor_total: 7777, litros: 13333, preco_litro: null },
      { valor_total: 7777, litros: null, preco_litro: 5833 },
      { valor_total: 3, litros: 1, preco_litro: null },
    ]

    for (const caso of casos) {
      const { litros, preco_litro } = derivar(caso)
      expect(Number.isInteger(litros)).toBe(true)
      expect(Number.isInteger(preco_litro)).toBe(true)
    }
  })
})

describe('as duas derivações usam o mesmo fator', () => {
  it('vai e volta sem deslizar de unidade', () => {
    const preco = derivarPrecoLitro(17992, 30500)
    expect(preco).toBe(5899)
    expect(derivarLitros(17992, preco)).toBe(30500)

    const litros = derivarLitros(24618, 5899)
    expect(litros).toBe(41732)
    expect(derivarPrecoLitro(24618, litros)).toBe(5899)
  })
})
