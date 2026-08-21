import 'fake-indexeddb/auto'

import fc from 'fast-check'
import { beforeEach, describe, expect, it } from 'vitest'

import { base, limparBaseLocal, TABELAS_ESPELHADAS } from '@/dados/dexie'
import {
  criarAbastecimento,
  editarAbastecimento,
  excluirAbastecimento,
  type ContextoDeEscrita,
} from '@/dados/sync/escrita'
import { esquecerSync } from '@/dados/sync/marcador'
import { puxar } from '@/dados/sync/pull'
import { empurrar } from '@/dados/sync/push'
import { criarServidorFalso } from '@/dados/sync/servidor-falso'
import { esquemaAbastecimento, type EntradaDeAbastecimento } from '@/dominio'
import { ID_CASA, ID_CIVIC, ID_LEONARDO } from '@/dominio/fixtures/frota'

/**
 * Propriedades da camada de sync, na mesma divisão de geradores da 13.10.
 *
 * - **Sequência coerente de operações** para o que só vale sobre uso real:
 *   drenar o outbox não duplica, e o estado local converge para o do servidor
 * - **Resposta hostil do servidor** para o que precisa valer sempre: o pull não
 *   lança, o espelho nunca guarda linha inválida, e o marcador não anda para
 *   trás
 *
 * A distinção não é estética. Afirmar "o espelho fica igual ao servidor" sobre
 * resposta arbitrária seria falso, e afirmar "nada lança" só sobre sequência
 * bem formada não testaria nada.
 */

const CONTEXTO_BASE = { casa_id: ID_CASA, usuario_id: ID_LEONARDO }

/** O relógio do servidor falso, e a referência do desvio do aparelho. */
const RELOGIO_DO_SERVIDOR = '2026-08-20T12:00:00.000Z'

/**
 * O relógio do aparelho, que pode estar **adiantado** em relação ao servidor.
 *
 * Sem esse desvio o roteiro só exercita o caso fácil: com o relógio local
 * atrasado, a versão do servidor sempre parece mais nova e o pull conserta
 * qualquer descuido do push. Relógio adiantado é o caso que a 13.5 teme, e é
 * o que obriga o push a escrever de volta a linha devolvida pelo servidor.
 */
function contexto(
  sequencia: { valor: number },
  desvioEmHoras: number,
): ContextoDeEscrita {
  const base = Date.parse(RELOGIO_DO_SERVIDOR) + desvioEmHoras * 3_600_000
  return {
    ...CONTEXTO_BASE,
    agora: () => new Date(base + sequencia.valor * 1000),
    novoId: () => {
      sequencia.valor += 1
      return `50000000-0000-4000-8000-${String(sequencia.valor).padStart(12, '0')}`
    },
  }
}

const ENTRADA: EntradaDeAbastecimento = {
  veiculo_id: ID_CIVIC,
  data: '2026-08-18',
  valor_total: 15_000,
  litros: 25_000,
  preco_litro: null,
  odometro: 85_600,
  tanque_cheio: true,
  posto_id: null,
  combustivel: 'gasolina',
  pagante_id: ID_LEONARDO,
  observacao: null,
}

// Sequência coerente de operações -----------------------------------------

/**
 * Um roteiro de uso: criar registros, editar e excluir alguns, com quedas de
 * conexão no meio. É o que um dia de uso da casa produz, não uma sequência
 * arbitrária de bytes.
 */
const arbitrarioDeRoteiro = fc.array(
  fc.oneof(
    fc.record({ acao: fc.constant('criar' as const), valor: fc.integer({ min: 100, max: 90_000 }) }),
    fc.record({ acao: fc.constant('editar' as const), alvo: fc.nat(), valor: fc.integer({ min: 100, max: 90_000 }) }),
    fc.record({ acao: fc.constant('excluir' as const), alvo: fc.nat() }),
    fc.record({ acao: fc.constant('cair' as const) }),
    fc.record({ acao: fc.constant('sincronizar' as const) }),
  ),
  { minLength: 1, maxLength: 25 },
)

type Roteiro = typeof arbitrarioDeRoteiro extends fc.Arbitrary<infer T> ? T : never

/** Roteiro mais o desvio de relógio do aparelho, em horas. */
const arbitrarioDeCenario = fc.record({
  roteiro: arbitrarioDeRoteiro,
  desvioEmHoras: fc.integer({ min: -48, max: 48 }),
})

async function executar(roteiro: Roteiro, desvioEmHoras: number) {
  const servidor = criarServidorFalso(RELOGIO_DO_SERVIDOR)
  const sequencia = { valor: 0 }
  const criados: string[] = []
  let offline = false

  for (const passo of roteiro) {
    switch (passo.acao) {
      case 'criar': {
        const linha = await criarAbastecimento(
          { ...ENTRADA, valor_total: passo.valor },
          contexto(sequencia, desvioEmHoras),
        )
        criados.push(linha.id)
        break
      }
      case 'editar': {
        if (criados.length === 0) break
        const id = criados[passo.alvo % criados.length]
        const atual = await base.abastecimento.get(id)
        if (atual === undefined || atual.deletado_em !== null) break
        await editarAbastecimento(
          id,
          { ...ENTRADA, valor_total: passo.valor },
          contexto(sequencia, desvioEmHoras),
        )
        break
      }
      case 'excluir': {
        if (criados.length === 0) break
        await excluirAbastecimento(
          criados[passo.alvo % criados.length],
          contexto(sequencia, desvioEmHoras),
        )
        break
      }
      case 'cair': {
        offline = !offline
        if (offline) servidor.ficarOffline()
        else servidor.voltarOnline()
        break
      }
      case 'sincronizar': {
        await empurrar(servidor.cliente)
        await puxar(servidor.cliente)
        break
      }
    }
  }

  // A conexão sempre volta no fim, que é o cenário do critério de aceite 4.
  servidor.voltarOnline()
  await empurrar(servidor.cliente)
  await puxar(servidor.cliente)

  return { servidor, criados: new Set(criados) }
}

beforeEach(async () => {
  await limparBaseLocal()
  esquecerSync(TABELAS_ESPELHADAS)
})

describe('sequência coerente de operações', () => {
  it('drenar o outbox nunca duplica registro', async () => {
    await fc.assert(
      fc.asyncProperty(arbitrarioDeCenario, async ({ roteiro, desvioEmHoras }) => {
        await limparBaseLocal()
        esquecerSync(TABELAS_ESPELHADAS)

        const { servidor, criados } = await executar(roteiro, desvioEmHoras)
        const noServidor = servidor.linhas('abastecimento')
        const ids = noServidor.map((linha) => String(linha.id))

        // Um registro por id criado, nem mais nem menos. É o upsert por id da
        // 13.6 sustentando o critério de aceite 4.
        expect(new Set(ids).size).toBe(ids.length)
        expect(new Set(ids)).toEqual(criados)
      }),
      { numRuns: 40 },
    )
  })

  it('depois da última sincronização, a fila fica vazia e o espelho converge', async () => {
    await fc.assert(
      fc.asyncProperty(arbitrarioDeCenario, async ({ roteiro, desvioEmHoras }) => {
        await limparBaseLocal()
        esquecerSync(TABELAS_ESPELHADAS)

        const { servidor } = await executar(roteiro, desvioEmHoras)

        expect(await base.outbox.count()).toBe(0)

        for (const linha of servidor.linhas('abastecimento')) {
          const local = await base.abastecimento.get(String(linha.id))
          expect(local).toBeDefined()
          // O que vale é o timestamp do servidor (13.5): se o local ficasse com
          // o provisório, o pull passaria a descartar a versão de verdade.
          expect(local?.atualizado_em).toBe(linha.atualizado_em)
          expect(local?.deletado_em ?? null).toBe(linha.deletado_em ?? null)
        }
      }),
      { numRuns: 40 },
    )
  })
})

// Resposta hostil do servidor ---------------------------------------------

const arbitrarioDeLinhaHostil = fc.dictionary(
  fc.constantFrom(
    'id',
    'casa_id',
    'veiculo_id',
    'data',
    'valor_total',
    'litros',
    'preco_litro',
    'odometro',
    'tanque_cheio',
    'atualizado_em',
    'criado_em',
    'deletado_em',
    'coluna_que_ninguem_mapeou',
  ),
  fc.oneof(
    fc.string(),
    fc.integer(),
    fc.double(),
    fc.boolean(),
    fc.constant(null),
    fc.constant(undefined),
    fc.uuid(),
    fc.constant('2026-08-20T12:00:00.000Z'),
    fc.constant('99999999.999'),
  ),
  { maxKeys: 13 },
)

describe('resposta hostil do servidor', () => {
  it('nenhuma resposta faz o pull lançar', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(arbitrarioDeLinhaHostil, { maxLength: 12 }),
        async (linhas) => {
          await limparBaseLocal()
          esquecerSync(TABELAS_ESPELHADAS)

          const servidor = criarServidorFalso()
          // Sem `id` a linha nem entra no servidor; o que interessa é o mapper.
          servidor.semear(
            'abastecimento',
            linhas.map((linha, indice) => ({ ...linha, id: `linha-${indice}` })),
          )

          await expect(puxar(servidor.cliente)).resolves.toBeDefined()
        },
      ),
      { numRuns: 60 },
    )
  })

  it('nenhuma linha recebida desaparece sem rastro', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(arbitrarioDeLinhaHostil, { maxLength: 12 }),
        async (linhas) => {
          await limparBaseLocal()
          esquecerSync(TABELAS_ESPELHADAS)

          const servidor = criarServidorFalso()
          // `id` e `atualizado_em` fixos, e só eles: sem um `atualizado_em`
          // ordenável a linha nem sairia do servidor, e a propriedade estaria
          // afirmando algo sobre linha que nunca chegou. O resto do conteúdo
          // continua hostil, que é o que o mapper precisa enfrentar.
          const semeadas = linhas.map((linha, indice) => ({
            ...linha,
            id: `50000000-0000-4000-8000-${String(indice).padStart(12, '0')}`,
            atualizado_em: '2026-08-20T12:00:00.000Z',
          }))
          servidor.semear('abastecimento', semeadas)

          await puxar(servidor.cliente)

          const noEspelho = new Set(
            (await base.abastecimento.toArray()).map((linha) => linha.id),
          )
          const naQuarentena = new Set(
            (await base.quarentena.toArray()).map((entrada) => entrada.id_da_linha),
          )

          // Base local vazia e outbox vazio: nenhuma regra de conflito pode
          // recusar linha aqui. Então cada linha recebida tem que estar no
          // espelho ou na quarentena. É esta a garantia que o marcador sozinho
          // não dava: sem a quarentena, a linha ilegível simplesmente sumia e o
          // marcador passava por cima dela para sempre.
          for (const linha of semeadas) {
            const id = String(linha.id)
            expect(noEspelho.has(id) || naQuarentena.has(id), id).toBe(true)
          }
        },
      ),
      { numRuns: 60 },
    )
  })

  it('o espelho nunca guarda linha que o schema da 4.5 recusaria', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(arbitrarioDeLinhaHostil, { maxLength: 12 }),
        async (linhas) => {
          await limparBaseLocal()
          esquecerSync(TABELAS_ESPELHADAS)

          const servidor = criarServidorFalso()
          servidor.semear(
            'abastecimento',
            linhas.map((linha, indice) => ({ ...linha, id: `linha-${indice}` })),
          )

          const resultado = await puxar(servidor.cliente)
          expect(resultado.ilegiveis + resultado.aplicadas).toBeLessThanOrEqual(
            resultado.recebidas,
          )

          // A garantia que interessa: o que passou pela fronteira é válido, e
          // nenhuma tela vai encontrar NaN num total por causa do pull.
          for (const linha of await base.abastecimento.toArray()) {
            expect(() => esquemaAbastecimento.parse(linha)).not.toThrow()
          }
        },
      ),
      { numRuns: 60 },
    )
  })
})
