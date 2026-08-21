import type { SupabaseClient } from '@supabase/supabase-js'

import { base, TABELAS_ESPELHADAS, type TabelaEspelhada } from '@/dados/dexie'
import { doServidor } from '@/dados/sync/mapa'
import { registrarUltimoSync, ultimoSync } from '@/dados/sync/marcador'
import { idsPendentes } from '@/dados/sync/outbox'

/**
 * O pull da 13.6: sincronização incremental por `atualizado_em`.
 *
 * ```
 * desde = ultimo_sync[tabela]  (ISO, default 1970)
 * linhas = select * from tabela where atualizado_em > desde
 * para cada linha:
 *   local = dexie.get(linha.id)
 *   se local ausente ou linha.atualizado_em > local.atualizado_em:
 *     dexie.put(linha)
 * ultimo_sync[tabela] = max(atualizado_em recebido)
 * ```
 *
 * Duas guardas em cima disso, que a 7.2 pede e o pseudocódigo não mostra:
 * exclusão sempre vence, e edição local ainda não enviada não é sobrescrita.
 */

export type ResultadoDoPull = {
  recebidas: number
  aplicadas: number
  /**
   * Linhas que o mapper não conseguiu ler. Ver `aplicar`: não travam o resto da
   * sincronização, mas a interface precisa poder dizer que existem.
   */
  ilegiveis: number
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

export async function puxar(cliente: SupabaseClient): Promise<ResultadoDoPull> {
  const pendentes = await idsPendentes()
  const total = { recebidas: 0, aplicadas: 0, ilegiveis: 0 }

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
      return { ...total, interrompidoPorRede: true }
    }

    if (resposta.error !== null) {
      return { ...total, interrompidoPorRede: true }
    }

    const linhas = resposta.data ?? []
    total.recebidas += linhas.length

    const aplicado = await aplicar(tabela, linhas, pendentes)
    total.aplicadas += aplicado.aplicadas
    total.ilegiveis += aplicado.ilegiveis
  }

  return { ...total, interrompidoPorRede: false }
}

/**
 * Aplica as linhas de uma tabela.
 *
 * **Linha que o mapper não consegue ler é contada e pulada, não propagada.** A
 * alternativa seria deixar a exceção subir, e aí uma única linha estranha —
 * coluna nova que este cliente ainda não conhece, `numeric` com escala
 * inesperada — travaria a sincronização inteira para sempre, porque toda
 * tentativa seguinte buscaria a partir do mesmo marcador e bateria na mesma
 * linha. Uma linha faltando é ruim; o app parar de sincronizar é pior.
 *
 * Pular em silêncio também não serve, e é por isso que o resultado carrega
 * `ilegiveis`: a interface tem como dizer que algo não foi lido, em vez de a
 * pessoa descobrir sozinha que um registro não aparece no outro aparelho.
 */
async function aplicar(
  tabela: TabelaEspelhada,
  linhas: readonly Record<string, unknown>[],
  pendentes: Set<string>,
): Promise<{ aplicadas: number; ilegiveis: number }> {
  const espelho = base[tabela]
  let aplicadas = 0
  let ilegiveis = 0

  for (const bruta of linhas) {
    let linha: LinhaLocal
    try {
      linha = doServidor(tabela, bruta) as LinhaLocal
    } catch {
      ilegiveis += 1
      // O marcador só anda se o timestamp bruto for utilizável. Sem ele, esta
      // linha volta na próxima sincronização, que é o comportamento correto:
      // pode ter sido falha transitória de serialização.
      const bruto = bruta.atualizado_em
      if (typeof bruto === 'string') registrarUltimoSync(tabela, bruto)
      continue
    }

    const local = (await espelho.get(linha.id)) as LinhaLocal | undefined

    if (deveAplicar(linha, local, pendentes)) {
      await espelho.put(linha as never)
      aplicadas += 1
    }

    // O marcador anda mesmo quando a linha não é aplicada: ela **foi** recebida,
    // e pedir de novo na próxima sincronização não mudaria a decisão.
    registrarUltimoSync(tabela, linha.atualizado_em)
  }

  return { aplicadas, ilegiveis }
}
