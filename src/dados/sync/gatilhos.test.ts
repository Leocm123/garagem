import 'fake-indexeddb/auto'

import type { SupabaseClient } from '@supabase/supabase-js'
import { beforeEach, expect, it, vi } from 'vitest'

import { limparBaseLocal, TABELAS_ESPELHADAS } from '@/dados/dexie'
import { criarAbastecimento, type ContextoDeEscrita } from '@/dados/sync/escrita'
import { esquecerSync } from '@/dados/sync/marcador'
import { criarServidorFalso, type ServidorFalso } from '@/dados/sync/servidor-falso'
import type { EntradaDeAbastecimento } from '@/dominio'
import { ID_CASA, ID_CIVIC, ID_LEONARDO } from '@/dominio/fixtures/frota'

/**
 * Os gatilhos da 13.6 e o dedup de chamada concorrente de `sincronizar`.
 *
 * `sync.test.ts` exercita `empurrar` e `puxar` diretamente, o que é o certo para
 * o algoritmo, mas deixa de fora justamente o pedaço que **compõe** os dois — e
 * era ali que estava o defeito do critério de aceite 4. O teste ponta a ponta
 * viu o sintoma (registro pendente para sempre depois de voltar a conexão) e não
 * conseguiu apontar a causa porque enxerga só a tela. Este arquivo é a causa,
 * na camada em que ela mora.
 */

const servidorMock = vi.hoisted(() => ({ atual: null as SupabaseClient | null }))

vi.mock('@/dados/cliente', () => ({
  cliente: () => {
    if (servidorMock.atual === null) throw new Error('cliente de teste não instalado')
    return Promise.resolve(servidorMock.atual)
  },
}))

const { sincronizar } = await import('@/dados/sync')

let sequencia = 0
let instante = Date.parse('2026-08-18T15:00:00.000Z')

const contexto = (): ContextoDeEscrita => ({
  casa_id: ID_CASA,
  usuario_id: ID_LEONARDO,
  agora: () => new Date((instante += 1000)),
  novoId: () => {
    sequencia += 1
    return `60000000-0000-4000-8000-${String(sequencia).padStart(12, '0')}`
  },
})

const ENTRADA: EntradaDeAbastecimento = {
  veiculo_id: ID_CIVIC,
  data: '2026-08-18',
  valor_total: 15_000,
  litros: null,
  preco_litro: null,
  odometro: null,
  tanque_cheio: false,
  posto_id: null,
  combustivel: 'gasolina',
  pagante_id: ID_LEONARDO,
  observacao: null,
}

beforeEach(async () => {
  await limparBaseLocal()
  esquecerSync(TABELAS_ESPELHADAS)
  servidorMock.atual = null
})

/**
 * Envolve o client do servidor falso para dar ao teste um ponto de controle
 * onde ele precisa: no **primeiro select do pull**, que é logo depois de o push
 * ter desistido por rede e ainda dentro da mesma sincronização.
 *
 * É esse instante que a janela do defeito exige. Gatilho que chega antes de o
 * push ler a fila é inofensivo, porque o push que está rodando ainda vai ver a
 * operação; o que chega depois de ele ter desistido é o que se perde.
 */
function comPortaoNoPrimeiroPull(
  servidor: ServidorFalso,
  avisarQueChamou: () => void,
  portao: Promise<void>,
): SupabaseClient {
  const real = servidor.cliente as unknown as { from: (n: string) => any }
  let pendente = true

  return {
    from(nome: string) {
      const construtor = real.from(nome)

      return {
        ...construtor,
        select(colunas: string) {
          const consulta = construtor.select(colunas)
          if (!pendente) return consulta
          pendente = false

          return {
            gt(coluna: string, valor: string) {
              const filtrada = consulta.gt(coluna, valor)
              return {
                async order(ordenarPor: string, opcoes: unknown) {
                  avisarQueChamou()
                  await portao
                  return filtrada.order(ordenarPor, opcoes)
                },
              }
            },
          }
        },
      }
    },
  } as unknown as SupabaseClient
}

/**
 * O critério de aceite 4 no ponto em que ele quase se perdeu: a conexão volta
 * **enquanto** a sincronização que falhou por rede ainda está rodando.
 *
 * Não é cenário de laboratório, é o posto com sinal ruim: salvar dispara o push
 * otimista, o push tropeça na rede, e o sinal volta um segundo depois — antes de
 * aquela sincronização terminar. Se o gatilho `online` que chega nessa janela
 * for descartado por já haver sincronização em andamento, nada mais tenta, e o
 * registro fica pendente até alguém reabrir o app. Sem erro, sem sintoma.
 *
 * Visto reprovando antes de entrar, como a 13.10 exige: com o dedup que só
 * devolvia a promessa em andamento, o servidor terminava com zero linhas e a
 * operação seguia na fila.
 */
it('gatilho que chega durante uma sincronização não é perdido', async () => {
  const servidor = criarServidorFalso()
  servidor.ficarOffline()

  let liberar = (): void => {}
  const portao = new Promise<void>((ok) => {
    liberar = ok
  })
  let avisar = (): void => {}
  const pushDesistiu = new Promise<void>((ok) => {
    avisar = ok
  })

  servidorMock.atual = comPortaoNoPrimeiroPull(servidor, () => avisar(), portao)

  const linha = await criarAbastecimento(ENTRADA, contexto())

  // Push otimista da escrita local: tenta, falha por rede, e a sincronização
  // segue para o pull — onde o portão a segura.
  const emAndamento = sincronizar()
  await pushDesistiu

  // A conexão volta, e o `online` chega com a sincronização anterior ainda
  // rodando. É a janela inteira do defeito.
  servidor.voltarOnline()
  const durante = sincronizar()

  liberar()
  await emAndamento
  await durante

  // O gatilho não pode ter sido engolido: a operação tem que ter subido.
  await vi.waitFor(() => {
    expect(servidor.linhas('abastecimento')).toHaveLength(1)
  })

  expect(servidor.linhas('abastecimento')[0].id).toBe(linha.id)
})

/**
 * A outra metade da decisão, e a razão de a passada extra ser condicional.
 *
 * Abrir o app chama `sincronizar` duas vezes no mesmo tique: uma por
 * `iniciarSincronizacao`, outra pelo provedor de sessão, que precisa do
 * resultado do primeiro pull para decidir entre "sem casa" e "primeiro sync".
 * Se toda chamada concorrente rendesse uma passada de trás, **toda abertura**
 * varreria as cinco tabelas duas vezes — e a 1.3 é sobre o posto com sinal ruim.
 *
 * O gatilho que chega antes de a sincronização ir para a rede é inofensivo: o
 * push que está começando ainda vai ler a fila inteira. Não vale passada extra,
 * e este teste é o que impede alguém de "simplificar" a condição.
 */
it('gatilho antes de ir para a rede não rende varredura extra', async () => {
  const servidor = criarServidorFalso()
  servidorMock.atual = servidor.cliente

  // As duas no mesmo tique, como na montagem do provedor de sessão.
  const primeira = sincronizar()
  const segunda = sincronizar()
  await Promise.all([primeira, segunda])

  const depoisDaAbertura = servidor.contagem().selects
  // Uma varredura: um select por tabela espelhada, e nada mais.
  expect(depoisDaAbertura).toBe(TABELAS_ESPELHADAS.length)

  // E a passada de trás não chega atrasada: espera o suficiente para ela
  // aparecer, se existisse.
  await new Promise((ok) => setTimeout(ok, 50))
  expect(servidor.contagem().selects).toBe(depoisDaAbertura)
})
