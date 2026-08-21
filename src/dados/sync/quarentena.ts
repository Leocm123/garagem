import { base, type TabelaEspelhada } from '@/dados/dexie'

/**
 * A quarentena: o caminho de volta das linhas que o mapper não conseguiu ler.
 *
 * Pular a linha ilegível e seguir é a decisão certa — a alternativa trava a
 * sincronização em laço permanente, porque toda tentativa parte do mesmo
 * marcador e bate na mesma linha. Mas pular **e deixar o marcador passar por
 * cima** cria um problema pior e mais silencioso: se a causa era um defeito de
 * mapper corrigido depois, aquela linha fica invisível **neste aparelho para
 * sempre**, enquanto aparece normalmente para quem sincronizou depois da
 * correção. Dois aparelhos da mesma casa mostrando totais diferentes, sem
 * nenhum sintoma que aponte o motivo.
 *
 * Então a linha ilegível é guardada aqui como veio, e **todo pull tenta
 * reprocessar a quarentena antes de seguir**. Linha que passou a ser legível
 * entra no espelho e sai da quarentena. O marcador pode avançar tranquilo,
 * porque ele deixou de ser o único caminho de volta.
 *
 * A quarentena não tem teto de tamanho de propósito. Um limite protegeria
 * contra crescimento local em troca de descartar exatamente a linha que este
 * mecanismo existe para não perder.
 */
export type LinhaEmQuarentena = {
  /** `tabela:id`. O id de uma linha só é único dentro da tabela dela. */
  chave: string
  tabela: TabelaEspelhada
  /** `null` quando a linha chegou sem id utilizável, o que a torna insalvável. */
  id_da_linha: string | null
  /** O `atualizado_em` bruto, quando legível. Serve para diagnóstico. */
  atualizado_em: string | null
  /** A linha exatamente como o servidor mandou, que é o que será reprocessado. */
  bruta: Record<string, unknown>
  erro: string
  tentativas: number
  primeira_vez_em: string
  ultima_tentativa_em: string
}

/**
 * Identidade estável para linha sem id utilizável.
 *
 * Sem ela, a mesma linha ruim criaria uma entrada nova a cada pull. djb2 é
 * suficiente: não é criptografia, é só um jeito curto e determinístico de dizer
 * "esta é aquela mesma linha estranha de antes".
 */
function impressaoDigital(bruta: Record<string, unknown>): string {
  const texto = JSON.stringify(bruta)
  let hash = 5381
  for (let indice = 0; indice < texto.length; indice += 1) {
    hash = ((hash << 5) + hash + texto.charCodeAt(indice)) | 0
  }
  return `sem-id-${(hash >>> 0).toString(36)}`
}

export function chaveDeQuarentena(
  tabela: TabelaEspelhada,
  bruta: Record<string, unknown>,
): string {
  const id = typeof bruta.id === 'string' ? bruta.id : impressaoDigital(bruta)
  return `${tabela}:${id}`
}

/**
 * Guarda ou atualiza a entrada. Chegou de novo e continua ilegível: a versão
 * bruta é substituída pela mais recente e a contagem de tentativas soma.
 */
export async function guardarEmQuarentena(
  tabela: TabelaEspelhada,
  bruta: Record<string, unknown>,
  erro: string,
  agora: string,
): Promise<void> {
  const chave = chaveDeQuarentena(tabela, bruta)
  const anterior = await base.quarentena.get(chave)

  await base.quarentena.put({
    chave,
    tabela,
    id_da_linha: typeof bruta.id === 'string' ? bruta.id : null,
    atualizado_em:
      typeof bruta.atualizado_em === 'string' ? bruta.atualizado_em : null,
    bruta,
    erro,
    tentativas: (anterior?.tentativas ?? 0) + 1,
    primeira_vez_em: anterior?.primeira_vez_em ?? agora,
    ultima_tentativa_em: agora,
  })
}

/** Conta a tentativa de reprocessamento que também falhou. */
export async function contarTentativaDeQuarentena(
  chave: string,
  agora: string,
): Promise<void> {
  await base.quarentena
    .where('chave')
    .equals(chave)
    .modify((entrada) => {
      entrada.tentativas += 1
      entrada.ultima_tentativa_em = agora
    })
}

export async function esquecerDaQuarentena(chave: string): Promise<void> {
  await base.quarentena.delete(chave)
}

export function linhasEmQuarentena(): Promise<LinhaEmQuarentena[]> {
  return base.quarentena.toArray()
}

export async function chavesEmQuarentena(): Promise<Set<string>> {
  const guardadas = await base.quarentena.toArray()
  return new Set(guardadas.map((entrada) => entrada.chave))
}

export function tamanhoDaQuarentena(): Promise<number> {
  return base.quarentena.count()
}
