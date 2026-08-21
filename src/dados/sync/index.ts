import { cliente } from '@/dados/cliente'
import {
  criarAbastecimento,
  editarAbastecimento,
  excluirAbastecimento,
  type ContextoDeEscrita,
} from '@/dados/sync/escrita'
import { empurrar, type ResultadoDoPush } from '@/dados/sync/push'
import { puxar, type ResultadoDoPull } from '@/dados/sync/pull'
import type { Abastecimento, EntradaDeAbastecimento } from '@/dominio'

/**
 * A camada de sincronização (13.6), e uma das duas partes do projeto que falam
 * com o Supabase — a outra é a autenticação.
 *
 * `push.ts` e `pull.ts` recebem o client por parâmetro em vez de importá-lo. Não
 * é cerimônia de teste: é o que permite exercitar o sync inteiro contra um
 * servidor em memória, que é o único jeito de testar "voltou a conexão e não
 * duplicou" sem depender de rede.
 */

export type ResultadoDaSincronizacao = {
  push: ResultadoDoPush
  pull: ResultadoDoPull
}

let emAndamento: Promise<ResultadoDaSincronizacao> | null = null

/**
 * Push e depois pull, nessa ordem.
 *
 * Primeiro mandar o que é local, depois receber o que é remoto: na ordem
 * inversa, o pull veria a versão antiga da linha que ainda não subiu e teria
 * que decidir um conflito que não existe.
 *
 * Chamada concorrente não empilha. Os gatilhos da 13.6 disparam junto com
 * frequência — abrir o app já é `online` mais `visibilitychange` — e duas
 * drenagens simultâneas do mesmo outbox competiriam pela mesma operação.
 */
export function sincronizar(): Promise<ResultadoDaSincronizacao> {
  if (emAndamento !== null) return emAndamento

  emAndamento = (async () => {
    try {
      const supabase = await cliente()
      const push = await empurrar(supabase)
      const pull = await puxar(supabase)
      return { push, pull }
    } finally {
      emAndamento = null
    }
  })()

  return emAndamento
}

/** Dispara sem bloquear quem chamou, engolindo falha: o próximo gatilho tenta de novo. */
function sincronizarOtimista(): void {
  if (!ativo) return
  void sincronizar().catch(() => {})
}

/**
 * Os gatilhos ficam pendurados no `window` uma vez só, na carga do módulo, e o
 * que liga e desliga é esta chave.
 *
 * A primeira versão adicionava e removia os `addEventListener` no efeito do
 * provedor de sessão, e o teste ponta a ponta pegou o problema: qualquer
 * remontagem ou troca de identidade entre o desligar e o religar deixava o app
 * sem ouvinte de `online`, e o registro feito offline ficava pendente para
 * sempre — sem erro, sem sintoma, até alguém reabrir o app.
 *
 * Gatilho de sincronização não é estado de interface e não deveria depender do
 * ciclo de vida de um componente. O que depende da sessão é **sincronizar ou
 * não**, e isso é a chave.
 */
let ativo = false

if (typeof window !== 'undefined') {
  window.addEventListener('online', sincronizarOtimista)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') sincronizarOtimista()
  })
}

/**
 * Liga a sincronização e devolve como desligá-la.
 *
 * Os quatro gatilhos da 13.6: abrir o app (esta chamada), o evento `online`, o
 * `visibilitychange` e cada escrita local bem sucedida. `visibilitychange` está
 * na lista porque em celular o app raramente é fechado: ele é escondido, e
 * voltar para a aba é o momento mais provável de haver dado novo de outra
 * pessoa da casa.
 */
export function iniciarSincronizacao(): () => void {
  ativo = true
  sincronizarOtimista()

  return () => {
    ativo = false
  }
}

/**
 * As três operações offline da 7.4, cada uma seguida do push otimista que a
 * 13.6 pede. A linha volta já gravada: a tela não espera rede para mostrar o
 * registro, e nunca exibe spinner sobre dado que já existe localmente (7.3).
 */
export async function salvarNovoAbastecimento(
  entrada: EntradaDeAbastecimento,
  contexto: ContextoDeEscrita,
): Promise<Abastecimento> {
  const linha = await criarAbastecimento(entrada, contexto)
  sincronizarOtimista()
  return linha
}

export async function salvarEdicaoDeAbastecimento(
  id: string,
  entrada: EntradaDeAbastecimento,
  contexto: ContextoDeEscrita,
): Promise<Abastecimento> {
  const linha = await editarAbastecimento(id, entrada, contexto)
  sincronizarOtimista()
  return linha
}

export async function apagarAbastecimento(
  id: string,
  contexto: ContextoDeEscrita,
): Promise<Abastecimento> {
  const linha = await excluirAbastecimento(id, contexto)
  sincronizarOtimista()
  return linha
}

export type { ContextoDeEscrita }
