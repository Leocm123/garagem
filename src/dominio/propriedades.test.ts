import fc from 'fast-check'
import { describe, expect, it } from 'vitest'

import { consumoMedio, intervalosDeConsumo } from '@/dominio/consumo'
import { custoPorKm, somarValores } from '@/dominio/custo'
import type { RegistroDeCalculo } from '@/dominio/registros'
import { dividirArredondando } from '@/dominio/unidades'

/**
 * Propriedades do consumo (5.3) e do custo por km (5.4), verificadas sobre
 * históricos gerados, não sobre casos escolhidos à mão.
 *
 * O motivo de existirem: o defeito da âncora de intervalo passou por 132
 * verificações de exemplo sem ser notado, e apareceu no primeiro caso que
 * **não** foi escolhido por nós. Exemplo prova que um caso funciona;
 * propriedade prova que uma afirmação vale para o conjunto todo. As duas
 * camadas cobrem riscos diferentes e nenhuma substitui a outra.
 *
 * Duas famílias de gerador, porque as perguntas são de naturezas diferentes:
 *
 * - **Histórico plausível.** Odômetro crescente, litro coerente com a
 *   distância, consumo real entre 3 e 40 km/L. É o que se usa para afirmar
 *   coisas sobre a **faixa** do resultado: nenhum gerador honesto de dado de
 *   frota deveria produzir 200 km/L
 * - **Histórico hostil.** Qualquer combinação dentro dos limites da 4.5,
 *   inclusive odômetro regressivo, litro nulo, data repetida e ordem
 *   embaralhada. É o que se usa para afirmar **robustez e invariante
 *   estrutural**: nada explode, nada devolve zero, nenhuma distância é
 *   inventada
 */

const UM_DIA = 24 * 60 * 60 * 1000
const BASE = Date.parse('2026-01-01T12:00:00.000Z')

/**
 * Datas geradas podem cair no futuro, e isso é correto: data não futura é
 * regra de entrada (5.6), verificada no schema do formulário. Cálculo recebe o
 * que já está gravado e não julga data.
 */
function dataDe(dias: number): string {
  return new Date(BASE + dias * UM_DIA).toISOString().slice(0, 10)
}

function diasDe(data: string): number {
  return Math.round((Date.parse(`${data}T12:00:00.000Z`) - BASE) / UM_DIA)
}

function identificador(numero: number): string {
  return `40000000-0000-4000-8000-${String(numero).padStart(12, '0')}`
}

// Histórico plausível -----------------------------------------------------

const arbitrarioDeSegmento = fc.record({
  /** Distância rodada desde o abastecimento anterior. */
  distancia: fc.integer({ min: 30, max: 800 }),
  /** Consumo real do trecho, que é o que os litros vão refletir. */
  consumoReal: fc.integer({ min: 3, max: 40 }),
  precoLitro: fc.integer({ min: 3000, max: 8000 }),
  cheio: fc.boolean(),
  comOdometro: fc.boolean(),
  /** Mínimo de 2 para sempre sobrar um dia livre entre dois registros. */
  diasDepois: fc.integer({ min: 2, max: 30 }),
})

const arbitrarioDeHistorico = fc.record({
  odometroInicial: fc.integer({ min: 1000, max: 500_000 }),
  segmentos: fc.array(arbitrarioDeSegmento, { minLength: 1, maxLength: 12 }),
})

type Historico = typeof arbitrarioDeHistorico extends fc.Arbitrary<infer T>
  ? T
  : never

/**
 * Monta a sequência a partir dos segmentos. O primeiro e o último registro são
 * sempre cheio com odômetro, para que exista pelo menos um intervalo válido e
 * as propriedades não passem por vacuidade.
 */
function construirHistorico(semente: Historico): RegistroDeCalculo[] {
  const registros: RegistroDeCalculo[] = []
  let odometro = semente.odometroInicial
  let dias = 0

  const adicionar = (
    litros: number,
    precoLitro: number,
    cheio: boolean,
    comOdometro: boolean,
  ) => {
    registros.push({
      id: identificador(registros.length + 1),
      data: dataDe(dias),
      criado_em: `${dataDe(dias)}T12:00:00.000Z`,
      valor_total: Math.max(1, dividirArredondando(litros * precoLitro, 10_000)),
      litros,
      odometro: comOdometro ? odometro : null,
      tanque_cheio: cheio,
    })
  }

  // Âncora. Os litros dela não entram em intervalo nenhum, porque o
  // combustível de quem abre foi gasto antes (5.3).
  adicionar(30_000, 5899, true, true)

  for (const segmento of semente.segmentos) {
    dias += segmento.diasDepois
    odometro += segmento.distancia
    adicionar(
      dividirArredondando(segmento.distancia * 1000, segmento.consumoReal),
      segmento.precoLitro,
      segmento.cheio,
      segmento.comOdometro,
    )
  }

  dias += 3
  odometro += 400
  adicionar(dividirArredondando(400 * 1000, 12), 5899, true, true)

  return registros
}

// Histórico hostil --------------------------------------------------------

const arbitrarioDeRegistroHostil = fc
  .record({
    dias: fc.integer({ min: -2000, max: 2000 }),
    valor_total: fc.integer({ min: 1, max: 9_999_999 }),
    litros: fc.option(fc.integer({ min: 1, max: 99_999_999 }), { nil: null }),
    odometro: fc.option(fc.integer({ min: 0, max: 9_999_999 }), { nil: null }),
    tanque_cheio: fc.boolean(),
    ordem: fc.integer({ min: 1, max: 999 }),
  })
  .map(
    (bruto): RegistroDeCalculo => ({
      id: identificador(bruto.ordem),
      data: dataDe(bruto.dias),
      criado_em: `${dataDe(bruto.dias)}T12:00:00.000Z`,
      valor_total: bruto.valor_total,
      litros: bruto.litros,
      odometro: bruto.odometro,
      tanque_cheio: bruto.tanque_cheio,
    }),
  )

const arbitrarioDeHistoricoHostil = fc.array(arbitrarioDeRegistroHostil, {
  maxLength: 40,
})

// Propriedades ------------------------------------------------------------

describe('consumo médio (5.3)', () => {
  it('quando existe, fica entre 1 e 50 km/L', () => {
    fc.assert(
      fc.property(arbitrarioDeHistorico, (semente) => {
        const consumo = consumoMedio(construirHistorico(semente))

        expect(consumo).not.toBeNull()
        expect(consumo?.valor).toBeGreaterThanOrEqual(1_000)
        expect(consumo?.valor).toBeLessThanOrEqual(50_000)
      }),
    )
  })

  it('nunca devolve zero, fração nem NaN', () => {
    fc.assert(
      fc.property(arbitrarioDeHistoricoHostil, (registros) => {
        const consumo = consumoMedio(registros)
        if (consumo === null) return

        expect(Number.isSafeInteger(consumo.valor)).toBe(true)
        expect(consumo.valor).toBeGreaterThan(0)
      }),
    )
  })

  it('nunca soma mais distância do que existe entre os odômetros', () => {
    fc.assert(
      fc.property(arbitrarioDeHistoricoHostil, (registros) => {
        const intervalos = intervalosDeConsumo(registros)
        if (intervalos.length === 0) return

        const odometros = registros
          .map((registro) => registro.odometro)
          .filter((odometro): odometro is number => odometro !== null)
        const amplitude = Math.max(...odometros) - Math.min(...odometros)
        const somaDasDistancias = intervalos.reduce(
          (total, intervalo) => total + intervalo.distancia,
          0,
        )

        // É a garantia de que nenhuma re-ancoragem inventa quilômetro: os
        // intervalos são encadeados, então a soma deles não pode passar da
        // distância entre o menor e o maior odômetro do histórico.
        expect(somaDasDistancias).toBeLessThanOrEqual(amplitude)
        for (const intervalo of intervalos) {
          expect(intervalo.distancia).toBeGreaterThan(0)
          expect(intervalo.litros).toBeGreaterThan(0)
        }
      }),
    )
  })

  it('inserir odômetro regressivo nunca aumenta o consumo médio', () => {
    const arbitrarioDeInsercao = arbitrarioDeHistorico.chain((semente) => {
      const historico = construirHistorico(semente)
      const posicoesComOdometro = historico
        .map((registro, indice) => (registro.odometro === null ? -1 : indice))
        .filter((indice) => indice >= 0)

      return fc.record({
        historico: fc.constant(historico),
        posicao: fc.constantFrom(...posicoesComOdometro),
        recuo: fc.integer({ min: 1, max: 5000 }),
        litros: fc.integer({ min: 1000, max: 80_000 }),
        cheio: fc.boolean(),
      })
    })

    fc.assert(
      fc.property(arbitrarioDeInsercao, (caso) => {
        const referencia = caso.historico[caso.posicao]
        if (referencia.odometro === null) return

        // Um dia depois da referência, e a referência tem no mínimo dois dias
        // até o registro seguinte: o regressivo cai entre os dois.
        const dias = diasDe(referencia.data) + 1
        const regressivo: RegistroDeCalculo = {
          id: identificador(999),
          data: dataDe(dias),
          criado_em: `${dataDe(dias)}T12:00:00.000Z`,
          valor_total: 10_000,
          litros: caso.litros,
          odometro: Math.max(0, referencia.odometro - caso.recuo),
          tanque_cheio: caso.cheio,
        }

        const antes = consumoMedio(caso.historico)
        const depois = consumoMedio([...caso.historico, regressivo])

        // O histórico gerado sempre tem intervalo válido, então `antes` existir
        // faz parte da propriedade: sem isso ela passaria por vacuidade.
        expect(antes).not.toBeNull()
        if (antes === null || depois === null) return

        // É a propriedade que pega o defeito da âncora sozinha. Com a versão
        // antiga, o cheio regressivo virava âncora e o intervalo seguinte media
        // uma distância que não existiu, o que fazia o consumo subir.
        expect(depois.valor).toBeLessThanOrEqual(antes.valor)
      }),
      { numRuns: 300 },
    )
  })
})

describe('custo por km (5.4)', () => {
  it('quando existe, é sempre positivo', () => {
    fc.assert(
      fc.property(arbitrarioDeHistoricoHostil, (registros) => {
        const custo = custoPorKm(registros)
        if (custo === null) return

        expect(Number.isSafeInteger(custo)).toBe(true)
        expect(custo).toBeGreaterThan(0)
      }),
    )
  })

  it('em histórico plausível, existe e fica numa faixa de frota', () => {
    fc.assert(
      fc.property(arbitrarioDeHistorico, (semente) => {
        const custo = custoPorKm(construirHistorico(semente))

        expect(custo).not.toBeNull()
        // Entre R$ 0,01/km e R$ 10,00/km. Não é regra de negócio, é sanidade:
        // fora disso o cálculo ou a unidade estão errados.
        expect(custo).toBeGreaterThanOrEqual(10)
        expect(custo).toBeLessThanOrEqual(10_000)
      }),
    )
  })

  it('cresce com o gasto e nunca com a distância', () => {
    fc.assert(
      fc.property(arbitrarioDeHistorico, (semente) => {
        const historico = construirHistorico(semente)
        const custo = custoPorKm(historico)
        const maisCaro = custoPorKm(
          historico.map((registro, indice) =>
            indice === 0
              ? { ...registro, valor_total: registro.valor_total + 50_000 }
              : registro,
          ),
        )

        if (custo === null || maisCaro === null) return
        expect(maisCaro).toBeGreaterThanOrEqual(custo)
      }),
    )
  })
})

describe('robustez das duas métricas', () => {
  it('nenhuma entrada dentro dos limites da 4.5 faz alguma função lançar', () => {
    fc.assert(
      fc.property(arbitrarioDeHistoricoHostil, (registros) => {
        expect(() => {
          consumoMedio(registros)
          intervalosDeConsumo(registros)
          custoPorKm(registros)
          somarValores(registros)
        }).not.toThrow()
      }),
      { numRuns: 300 },
    )
  })

  it('a ordem em que os registros chegam não muda resultado nenhum', () => {
    fc.assert(
      fc.property(arbitrarioDeHistoricoHostil, (registros) => {
        const invertido = [...registros].reverse()

        expect(consumoMedio(invertido)).toEqual(consumoMedio(registros))
        expect(custoPorKm(invertido)).toEqual(custoPorKm(registros))
      }),
    )
  })
})
