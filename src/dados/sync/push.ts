import type { SupabaseClient } from '@supabase/supabase-js'

import { base } from '@/dados/dexie'
import { abastecimentoDoServidor } from '@/dados/sync/mapa'
import {
  filaPendente,
  registrarFalha,
  registrarTentativa,
  removerOperacao,
} from '@/dados/sync/outbox'

/**
 * O push da 13.6: drena o outbox em ordem, com upsert idempotente por `id`.
 *
 * ```
 * para cada op do outbox, ordenado por criado_local_em:
 *   upsert no Supabase com onConflict = 'id'
 *   se sucesso        -> remover op do outbox
 *   se erro de rede   -> parar o loop, tentar de novo depois
 *   se erro de regra  -> marcar op com erro e exibir ao usuário
 * ```
 *
 * O upsert por `id` é o que torna o reenvio idempotente: reenviar a mesma
 * operação duas vezes nunca duplica registro, que é o critério de aceite 4.
 * Como o uuid nasce no cliente (7.1), o servidor não tem como gerar um id
 * diferente para a mesma linha.
 *
 * Erro de rede para o loop porque a ordem importa e porque insistir sem conexão
 * só gasta bateria. Erro de regra não para: é definitivo para aquela operação —
 * o servidor vai recusar de novo — e não tem por que bloquear as outras.
 */

export type ResultadoDoPush = {
  enviadas: number
  comFalhaDeRegra: number
  /** Sobrou fila para a próxima tentativa. */
  interrompidoPorRede: boolean
}

/**
 * Distingue falha transitória de recusa definitiva.
 *
 * O PostgREST sempre devolve `code` numa recusa de regra: `P0001` para
 * `raise exception` de trigger, `42501` para violação de RLS, `23xxx` para
 * constraint. Falha de rede não tem código, porque não houve resposta.
 *
 * A classificação errada tem consequências assimétricas, e é por isso que ela
 * é conservadora nesta direção: tratar recusa de regra como rede trava a fila
 * inteira para sempre, o que é pior do que marcar erro numa operação que talvez
 * fosse recuperável.
 */
function ehFalhaDeRede(erro: { code?: string | null } | null): boolean {
  return erro === null || erro.code === null || erro.code === undefined || erro.code === ''
}

export async function empurrar(cliente: SupabaseClient): Promise<ResultadoDoPush> {
  const fila = await filaPendente()
  let enviadas = 0
  let comFalhaDeRegra = 0

  for (const operacao of fila) {
    if (operacao.tipo !== 'upsert') {
      // A 13.6 define os dois tipos, mas a v1 não produz `delete`: exclusão é
      // soft delete (5.7) e delete físico não tem policy que o permita (13.5).
      await registrarFalha(operacao.id, 'Delete físico não existe na v1 (13.5)')
      comFalhaDeRegra += 1
      continue
    }

    let resposta
    try {
      resposta = await cliente
        .from(operacao.tabela)
        .upsert(operacao.payload, { onConflict: 'id' })
        .select()
    } catch {
      // `fetch` que nem chegou a responder: sem conexão, DNS, CORS.
      await registrarTentativa(operacao.id)
      return { enviadas, comFalhaDeRegra, interrompidoPorRede: true }
    }

    if (resposta.error !== null) {
      if (ehFalhaDeRede(resposta.error)) {
        await registrarTentativa(operacao.id)
        return { enviadas, comFalhaDeRegra, interrompidoPorRede: true }
      }

      await registrarFalha(operacao.id, resposta.error.message)
      comFalhaDeRegra += 1
      continue
    }

    // A linha devolvida pelo servidor vale mais que a local: ela traz o
    // `atualizado_em` do trigger (13.5). Sem esta escrita, a linha local ficaria
    // com o timestamp provisório do relógio do aparelho, e um relógio adiantado
    // faria o pull descartar para sempre a versão do servidor por parecer mais
    // antiga. É o mesmo motivo pelo qual o cliente não manda `atualizado_em`.
    const linha = resposta.data?.[0]
    if (linha !== undefined) {
      await base.abastecimento.put(abastecimentoDoServidor(linha))
    }

    await removerOperacao(operacao.id)
    enviadas += 1
  }

  return { enviadas, comFalhaDeRegra, interrompidoPorRede: false }
}
