import type { TabelaEspelhada } from '@/dados/dexie'

/**
 * O marcador de "até onde já sincronizei", por tabela.
 *
 * A 13.6 guarda isso em `localStorage`, e é o lugar certo: é um relógio, não
 * dado da casa, e não deve viajar junto com a base nem sobreviver a um
 * `limparBaseLocal` mal colocado.
 *
 * **Um marcador por tabela, e não um global.** A 13.6 escreve
 * `ultimo_sync = max(atualizado_em recebido)` dentro de um laço por tabela, e um
 * único marcador para todas perderia linha: se `abastecimento` chega até
 * 12:00 e `posto` só até 11:00, gravar o máximo global faz a próxima
 * sincronização pedir `posto` a partir de 12:00 e nunca mais buscar o que
 * mudou entre 11:00 e 12:00. Não é lentidão, é perda silenciosa de dado.
 *
 * O fallback em memória existe porque o pull também roda em teste e em
 * ambiente sem `localStorage`. Fora do navegador o marcador não precisa
 * sobreviver ao processo.
 */

const PREFIXO = 'garagem.ultimo_sync.'

/** Começo dos tempos, para a primeira sincronização trazer tudo. */
export const INICIO_DOS_TEMPOS = '1970-01-01T00:00:00.000Z'

const memoria = new Map<string, string>()

function armazenamento(): Storage | null {
  try {
    return globalThis.localStorage ?? null
  } catch {
    // Navegador com armazenamento bloqueado. Sincronizar sem memória entre
    // sessões é degradação aceitável; quebrar o app não é.
    return null
  }
}

export function ultimoSync(tabela: TabelaEspelhada): string {
  const chave = `${PREFIXO}${tabela}`
  const local = armazenamento()

  if (local === null) return memoria.get(chave) ?? INICIO_DOS_TEMPOS
  return local.getItem(chave) ?? INICIO_DOS_TEMPOS
}

export function registrarUltimoSync(
  tabela: TabelaEspelhada,
  atualizadoEm: string,
): void {
  const chave = `${PREFIXO}${tabela}`
  const local = armazenamento()

  // Nunca andar para trás: uma resposta fora de ordem não pode fazer a próxima
  // sincronização pedir de novo o que já foi aplicado.
  if (atualizadoEm <= ultimoSync(tabela)) return

  if (local === null) {
    memoria.set(chave, atualizadoEm)
    return
  }
  local.setItem(chave, atualizadoEm)
}

/** Zera os marcadores. Usado no "sair" e no teste. */
export function esquecerSync(tabelas: readonly TabelaEspelhada[]): void {
  const local = armazenamento()
  for (const tabela of tabelas) {
    const chave = `${PREFIXO}${tabela}`
    memoria.delete(chave)
    local?.removeItem(chave)
  }
}
