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
 * Houve gatilho depois de a sincronização atual já ter ido para a rede, e ele
 * merece uma passada própria. Ver a explicação em `sincronizar`.
 */
let gatilhoDurante = false

/**
 * A sincronização em andamento já foi para a rede, então ela não responde mais
 * por novidade que apareça agora: a fila que o push vai drenar já foi lida.
 *
 * Antes disso o gatilho é inofensivo e não vale passada extra — é exatamente o
 * caso de abrir o app, em que `iniciarSincronizacao` e a espera do primeiro sync
 * do provedor de sessão chamam as duas no mesmo tique, com a primeira ainda
 * carregando o chunk do client.
 */
let jaFoiParaRede = false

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
 *
 * ### Mas não empilhar não é o mesmo que descartar
 *
 * Devolver a promessa em andamento e parar aí custou o critério de aceite 4, e o
 * defeito era invisível de fora: **a sincronização que já passou pelo push não
 * pode responder por um gatilho que chegou depois disso.** O caso real é o posto
 * com sinal ruim. Salvar dispara o push otimista, o push tropeça na rede, o
 * sinal volta um segundo depois e o evento `online` cai numa sincronização que
 * ainda está rodando — mas cuja única tentativa de push já falhou. O gatilho era
 * descartado, nada mais tentava, e o registro ficava pendente até alguém reabrir
 * o app. Sem erro, sem sintoma.
 *
 * Então quem chega no meio continua sem empilhar, e continua recebendo a
 * promessa em andamento, mas fica **anotado**: ao terminar, roda mais uma
 * passada. Uma só, por mais gatilhos que tenham chegado — é uma anotação
 * booleana, não uma fila —, porque o que a passada seguinte precisa observar é
 * o estado do mundo agora, e ele é um só.
 *
 * E só é anotado o gatilho que chega depois de a sincronização ter ido para a
 * rede (`jaFoiParaRede`). Anotar todos seria correto e caro: abrir o app chama
 * `sincronizar` duas vezes no mesmo tique, e toda abertura passaria a fazer duas
 * varreduras completas das cinco tabelas para nada.
 */
export function sincronizar(): Promise<ResultadoDaSincronizacao> {
  if (emAndamento !== null) {
    if (jaFoiParaRede) gatilhoDurante = true
    return emAndamento
  }

  emAndamento = (async () => {
    try {
      const supabase = await cliente()
      jaFoiParaRede = true
      const push = await empurrar(supabase)
      const pull = await puxar(supabase)
      return { push, pull }
    } finally {
      emAndamento = null
      jaFoiParaRede = false
      if (gatilhoDurante) {
        gatilhoDurante = false
        // Sem `await`: quem chamou não espera a passada de trás, e a falha dela
        // é do mesmo tipo que a de qualquer gatilho — o próximo tenta de novo.
        void sincronizar().catch(() => {})
      }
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
