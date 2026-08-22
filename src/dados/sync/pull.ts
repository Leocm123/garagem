import type { SupabaseClient } from '@supabase/supabase-js'

import { mensagemDoErro } from '@/dados/erro'
import { base, TABELAS_ESPELHADAS, type TabelaEspelhada } from '@/dados/dexie'
import { doServidor } from '@/dados/sync/mapa'
import { registrarUltimoSync, ultimoSync } from '@/dados/sync/marcador'
import { idsPendentes } from '@/dados/sync/outbox'
import {
  chaveDeQuarentena,
  chavesEmQuarentena,
  contarTentativaDeQuarentena,
  esquecerDaQuarentena,
  guardarEmQuarentena,
  linhasEmQuarentena,
  tamanhoDaQuarentena,
} from '@/dados/sync/quarentena'

/**
 * O pull da 13.6: sincronização incremental por `atualizado_em`.
 *
 * ```
 * reprocessa a quarentena
 * para cada tabela espelhada:
 *   desde = ultimo_sync[tabela]  (ISO, default 1970)
 *   linhas = select * from tabela where atualizado_em > desde order by atualizado_em
 *   para cada linha:
 *     local = dexie.get(linha.id)
 *     se local ausente ou linha.atualizado_em > local.atualizado_em:
 *       dexie.put(linha)
 *   ultimo_sync[tabela] = max(atualizado_em recebido)
 * ```
 *
 * Três coisas em cima disso, que a 7.2 e a 13.6 exigem e o pseudocódigo não
 * mostra: exclusão sempre vence, edição local ainda não enviada não é
 * sobrescrita, e linha ilegível vai para a quarentena em vez de desaparecer.
 */

export type ResultadoDoPull = {
  recebidas: number
  aplicadas: number
  /** Linhas que estavam na quarentena e voltaram a ser legíveis. */
  recuperadas: number
  /** Linhas que o mapper não conseguiu ler nesta passada. */
  ilegiveis: number
  /** Tamanho da quarentena depois desta passada. */
  emQuarentena: number
  /** Alguma tabela não pôde ser lida. A próxima tentativa recomeça de onde parou. */
  interrompidoPorRede: boolean
}

type LinhaLocal = { id: string; atualizado_em: string; deletado_em?: string | null }

/**
 * A decisão de conflito da 7.2, num lugar só.
 *
 * - **Pendente local vence sempre.** Uma linha com operação no outbox tem
 *   alteração que o servidor ainda não viu. Aceitar a versão do servidor aqui
 *   apagaria a edição de quem está com o aparelho na mão, e ela seria perdida
 *   sem aviso. Quando o push subir, o próprio push escreve a linha devolvida
 *   pelo servidor e o empate se resolve
 * - **Exclusão vence atualização, independente do timestamp** (7.2). Registro
 *   excluído desaparece de toda a interface (5.7), e ressuscitar por causa de
 *   uma edição concorrente é o pior resultado possível: o total do mês volta a
 *   contar algo que a pessoa já apagou
 * - **No resto, last-write-wins por `atualizado_em`**, que é sempre do servidor
 *   (13.5) e por isso comparável entre aparelhos
 */
function deveAplicar(
  linha: LinhaLocal,
  local: LinhaLocal | undefined,
  pendentes: Set<string>,
): boolean {
  if (pendentes.has(linha.id)) return false
  if (local === undefined) return true

  const excluidoLocalmente =
    local.deletado_em !== null && local.deletado_em !== undefined
  const chegouSemExclusao = linha.deletado_em === null || linha.deletado_em === undefined
  if (excluidoLocalmente && chegouSemExclusao) return false

  return linha.atualizado_em > local.atualizado_em
}

async function aplicarLinha(
  tabela: TabelaEspelhada,
  linha: LinhaLocal,
  pendentes: Set<string>,
): Promise<boolean> {
  const espelho = base[tabela]
  const local = (await espelho.get(linha.id)) as LinhaLocal | undefined

  if (!deveAplicar(linha, local, pendentes)) return false

  await espelho.put(linha as never)
  return true
}

export async function puxar(cliente: SupabaseClient): Promise<ResultadoDoPull> {
  const agora = new Date().toISOString()
  const pendentes = await idsPendentes()
  const total = { recebidas: 0, aplicadas: 0, recuperadas: 0, ilegiveis: 0 }

  // Antes de qualquer coisa, o que ficou para trás tem nova chance. Se um
  // defeito de mapper foi corrigido desde a última vez, é aqui que a linha
  // entra, e é o que impede o marcador de ser o único caminho de volta.
  const recuperacao = await reprocessarQuarentena(pendentes, agora)
  total.recuperadas = recuperacao.recuperadas
  total.aplicadas += recuperacao.aplicadas

  const emQuarentena = await chavesEmQuarentena()

  for (const tabela of TABELAS_ESPELHADAS) {
    const desde = ultimoSync(tabela)

    let resposta
    try {
      resposta = await cliente
        .from(tabela)
        .select('*')
        .gt('atualizado_em', desde)
        .order('atualizado_em', { ascending: true })
    } catch {
      return { ...total, emQuarentena: await tamanhoDaQuarentena(), interrompidoPorRede: true }
    }

    if (resposta.error !== null) {
      return { ...total, emQuarentena: await tamanhoDaQuarentena(), interrompidoPorRede: true }
    }

    const linhas = resposta.data ?? []
    total.recebidas += linhas.length

    const aplicado = await aplicar(tabela, linhas, pendentes, emQuarentena, agora)
    total.aplicadas += aplicado.aplicadas
    total.ilegiveis += aplicado.ilegiveis
  }

  return {
    ...total,
    emQuarentena: await tamanhoDaQuarentena(),
    interrompidoPorRede: false,
  }
}

/**
 * Tenta ler de novo cada linha guardada.
 *
 * O que decide a saída da quarentena é **voltar a ser legível**, não ser
 * aplicada. Linha que passa pelo mapper e é recusada pela regra de conflito —
 * porque a local é mais nova, ou está excluída — cumpriu seu ciclo e não tem por
 * que continuar guardada. Quarentena é sobre legibilidade; conflito é outra
 * decisão, e misturar as duas deixaria entrada presa para sempre.
 */
async function reprocessarQuarentena(
  pendentes: Set<string>,
  agora: string,
): Promise<{ recuperadas: number; aplicadas: number }> {
  const guardadas = await linhasEmQuarentena()
  let recuperadas = 0
  let aplicadas = 0

  for (const guardada of guardadas) {
    let linha: LinhaLocal
    try {
      linha = doServidor(guardada.tabela, guardada.bruta) as LinhaLocal
    } catch {
      await contarTentativaDeQuarentena(guardada.chave, agora)
      continue
    }

    if (await aplicarLinha(guardada.tabela, linha, pendentes)) aplicadas += 1
    await esquecerDaQuarentena(guardada.chave)
    recuperadas += 1
  }

  return { recuperadas, aplicadas }
}

/**
 * Aplica as linhas de uma tabela.
 *
 * **Linha que o mapper não consegue ler vai para a quarentena e é pulada, não
 * propagada.** Deixar a exceção subir travaria a sincronização inteira para
 * sempre, porque toda tentativa seguinte partiria do mesmo marcador e bateria na
 * mesma linha. Pular sem guardar seria pior de outra forma: com o marcador
 * passando por cima, a linha ficaria invisível **neste aparelho para sempre**,
 * mesmo depois de corrigido o defeito que a tornou ilegível, enquanto apareceria
 * normalmente para quem sincronizou depois da correção.
 *
 * Linha que chega legível e tinha entrada na quarentena sai dela: a versão nova
 * substitui a guardada.
 */
async function aplicar(
  tabela: TabelaEspelhada,
  linhas: readonly Record<string, unknown>[],
  pendentes: Set<string>,
  emQuarentena: Set<string>,
  agora: string,
): Promise<{ aplicadas: number; ilegiveis: number }> {
  let aplicadas = 0
  let ilegiveis = 0

  for (const bruta of linhas) {
    let linha: LinhaLocal
    try {
      linha = doServidor(tabela, bruta) as LinhaLocal
    } catch (erro) {
      ilegiveis += 1
      await guardarEmQuarentena(tabela, bruta, mensagemDe(erro), agora)

      // O marcador pode avançar porque a quarentena é o caminho de volta desta
      // linha. Sem ela, este avanço seria a perda definitiva.
      const bruto = bruta.atualizado_em
      if (typeof bruto === 'string') registrarUltimoSync(tabela, bruto)
      continue
    }

    if (await aplicarLinha(tabela, linha, pendentes)) aplicadas += 1

    const chave = chaveDeQuarentena(tabela, bruta)
    if (emQuarentena.has(chave)) {
      await esquecerDaQuarentena(chave)
      emQuarentena.delete(chave)
    }

    // O marcador anda mesmo quando a linha não é aplicada: ela **foi** recebida,
    // e pedir de novo na próxima sincronização não mudaria a decisão.
    registrarUltimoSync(tabela, linha.atualizado_em)
  }

  return { aplicadas, ilegiveis }
}

/**
 * O motivo que vai para a quarentena (13.6).
 *
 * Aqui o erro vem do mapper Zod, não do PostgREST, então ele já é `Error` de
 * verdade — mas passa pelo caminho único da 13.8 de todo jeito, para não haver
 * uma segunda cópia do idioma de extração esperando divergir. A alternativa é
 * `String(erro)` e não frase de tela: isto é diagnóstico, e ninguém lê.
 */
function mensagemDe(erro: unknown): string {
  return mensagemDoErro(erro, String(erro))
}
