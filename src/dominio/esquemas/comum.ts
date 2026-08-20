import { z } from 'zod'

/**
 * Tijolos compartilhados pelos schemas da seção 4.
 *
 * Dois tipos de schema convivem neste domínio e a diferença importa:
 *
 * - **Schema de entidade** é o espelho de uma linha do Postgres, do jeito que
 *   ela chega no pull (13.6) e fica no Dexie. Precisa aceitar tudo que o
 *   banco aceita, nem mais nem menos. Um schema de entidade rígido demais
 *   quebra a sincronização de um registro histórico legítimo.
 * - **Schema de entrada** é o que o formulário valida antes de gravar. É onde
 *   vivem as regras que dependem do agora — data não futura (5.6) e o teto de
 *   `veiculo.ano` (4.3) — que o banco não expressa por exigirem `now()` em
 *   contexto que só aceita função immutable (13.5).
 */

/**
 * Todos os IDs do modelo são UUID v4 (seção 4), mas a validação aceita
 * qualquer versão de propósito: o que este projeto gera é v4, e recusar uma
 * versão diferente vinda do servidor transformaria uma escolha de geração de
 * id em falha de sincronização.
 */
export const esquemaUuid = z.uuid()
export type Uuid = z.infer<typeof esquemaUuid>

/**
 * Timestamp em UTC, como o Postgres devolve `timestamptz` pelo PostgREST.
 * Aceita `Z` e deslocamento explícito, com ou sem fração de segundo.
 */
export const esquemaTimestamp = z.iso.datetime({ offset: true })
export type Timestamp = z.infer<typeof esquemaTimestamp>

/**
 * Data sem hora, `AAAA-MM-DD`, como o Postgres devolve `date`. Guardar data
 * de abastecimento como string ISO em vez de `Date` é deliberado: `data` é
 * dia de calendário, não instante, e um `Date` traria de volta o fuso que a
 * 5.6 fixa em `America/Sao_Paulo`. Comparação e ordenação de datas neste
 * formato funcionam como string.
 */
export const esquemaData = z.iso.date()
export type DataIso = z.infer<typeof esquemaData>

/** Texto obrigatório de entidade, com o mesmo teto do `check` do banco. */
export function textoObrigatorio(maximo: number) {
  return z.string().min(1).max(maximo)
}

/** Texto opcional de entidade. Coluna nula vira `null`, nunca `undefined`. */
export function textoOpcional(maximo: number) {
  return z.string().max(maximo).nullable()
}

/**
 * Texto de formulário: apara espaço nas pontas e converte campo vazio em
 * `null`. Sem isso, uma observação em branco viaja como string vazia e vira
 * uma linha de banco que parece preenchida.
 */
export function textoOpcionalDeEntrada(maximo: number) {
  return z
    .string()
    .trim()
    .max(maximo)
    .nullable()
    .transform((valor) => (valor === null || valor === '' ? null : valor))
}
