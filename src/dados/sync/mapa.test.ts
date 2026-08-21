import fc from 'fast-check'
import { describe, expect, it } from 'vitest'

import {
  abastecimentoDoServidor,
  abastecimentoParaServidor,
  paraDecimal,
  paraInteiro,
} from '@/dados/sync/mapa'
import { ABASTECIMENTOS } from '@/dominio/fixtures/frota'

/**
 * O mapper é a fronteira onde inteiro vira decimal (13.6). Erro aqui não
 * aparece como exceção: aparece como centavo faltando no total do mês, meses
 * depois, sem ninguém saber de onde veio.
 */
describe('paraDecimal', () => {
  it('escreve o texto que o numeric do Postgres aceita', () => {
    expect(paraDecimal(12345, 2)).toBe('123.45')
    expect(paraDecimal(7, 2)).toBe('0.07')
    expect(paraDecimal(0, 2)).toBe('0.00')
    expect(paraDecimal(41732, 3)).toBe('41.732')
    expect(paraDecimal(5899, 3)).toBe('5.899')
    expect(paraDecimal(84120, 0)).toBe('84120')
  })

  it('não usa separador de milhar, que é coisa de exibição', () => {
    expect(paraDecimal(999_999_999, 2)).toBe('9999999.99')
  })

  it('preserva o sinal', () => {
    expect(paraDecimal(-12345, 2)).toBe('-123.45')
  })
})

describe('paraInteiro', () => {
  it('lê decimal como texto, que é como o PostgREST costuma mandar numeric', () => {
    expect(paraInteiro('123.45', 2)).toBe(12345)
    expect(paraInteiro('0.07', 2)).toBe(7)
    expect(paraInteiro('41.732', 3)).toBe(41732)
    expect(paraInteiro('84120', 0)).toBe(84120)
  })

  it('lê também número, porque a serialização varia por versão', () => {
    expect(paraInteiro(123.45, 2)).toBe(12345)
    expect(paraInteiro(5.899, 3)).toBe(5899)
  })

  it('completa casa faltando em vez de deslocar a vírgula', () => {
    // "123.4" com 2 casas é R$ 123,40, não R$ 12,34.
    expect(paraInteiro('123.4', 2)).toBe(12340)
    expect(paraInteiro('123', 2)).toBe(12300)
  })

  it('arredonda casa excedente pela regra única do domínio', () => {
    expect(paraInteiro('123.455', 2)).toBe(12346)
    expect(paraInteiro('123.454', 2)).toBe(12345)
  })

  it('recusa valor fora do inteiro seguro em vez de perder precisão', () => {
    expect(() => paraInteiro('999999999999999999.99', 2)).toThrow(RangeError)
  })
})

describe('ida e volta pelo mapper', () => {
  it('preserva o inteiro para qualquer valor dentro dos limites da 4.5', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 9_999_999 }),
        fc.integer({ min: 2, max: 3 }),
        (valor, casas) => {
          expect(paraInteiro(paraDecimal(valor, casas), casas)).toBe(valor)
        },
      ),
    )
  })

  it('preserva toda linha da frota', () => {
    for (const linha of ABASTECIMENTOS) {
      const naRede = abastecimentoParaServidor(linha)
      const devolta = abastecimentoDoServidor({
        ...naRede,
        atualizado_em: linha.atualizado_em,
      })

      expect(devolta, linha.id).toEqual(linha)
    }
  })

  it('não manda atualizado_em, que é do servidor (13.5)', () => {
    const payload = abastecimentoParaServidor(ABASTECIMENTOS[0])

    expect('atualizado_em' in payload).toBe(false)
    // `criado_em` vai: a criação pode ter sido offline dias antes do push, e o
    // trigger de imutabilidade compara com o valor já gravado, que é o mesmo.
    expect(payload.criado_em).toBe(ABASTECIMENTOS[0].criado_em)
  })

  it('recusa linha malformada do servidor, com o schema da 4.5', () => {
    const payload = abastecimentoParaServidor(ABASTECIMENTOS[0])

    expect(() =>
      abastecimentoDoServidor({ ...payload, valor_total: '0.00' }),
    ).toThrow()
    expect(() =>
      abastecimentoDoServidor({ ...payload, atualizado_em: 'ontem' }),
    ).toThrow()
  })
})
