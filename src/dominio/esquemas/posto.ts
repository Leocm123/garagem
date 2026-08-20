import { z } from 'zod'

import {
  esquemaTimestamp,
  esquemaUuid,
  textoObrigatorio,
} from '@/dominio/esquemas/comum'
import { esquemaBandeiraPosto } from '@/dominio/esquemas/enums'

/**
 * Seção 4.4. Não existe unicidade de `apelido`, nem no banco nem aqui: a
 * decisão da 4.4 é que duplicata de posto é cosmética e que garantir
 * "sem acento e case-insensitive" no Postgres custaria extensão, função
 * wrapper e coluna gerada.
 */
export const esquemaPosto = z.object({
  id: esquemaUuid,
  casa_id: esquemaUuid,
  apelido: textoObrigatorio(50),
  bandeira: esquemaBandeiraPosto.nullable(),
  favorito: z.boolean(),
  arquivado_em: esquemaTimestamp.nullable(),
  criado_em: esquemaTimestamp,
  atualizado_em: esquemaTimestamp,
})
export type Posto = z.infer<typeof esquemaPosto>

/** Entrada da opção "Outro" do seletor de posto (5.9). */
export const esquemaEntradaDePosto = z.object({
  apelido: z.string().trim().min(1).max(50),
  bandeira: esquemaBandeiraPosto.nullable(),
  favorito: z.boolean(),
})
export type EntradaDePosto = z.infer<typeof esquemaEntradaDePosto>

/**
 * Normalização usada no aviso de nome parecido da 4.4: minúsculas, sem
 * acento, espaços colapsados. Serve para comparar, nunca para gravar — o
 * apelido guardado é o que a pessoa digitou.
 *
 * `NFD` separa a letra do acento e o filtro remove a marca diacrítica, que é
 * o mesmo efeito do `unaccent` do Postgres para o alfabeto que interessa
 * aqui.
 */
export function normalizarApelidoDePosto(apelido: string): string {
  return apelido
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ')
}

/**
 * O posto semelhante que dispara o aviso da 4.4, ou `null` quando o nome é
 * novo. Devolve o posto inteiro, e não um booleano, porque a pergunta da tela
 * é "Já existe um posto com nome parecido: X. Usar esse?" e precisa do X.
 */
export function postoSemelhante(
  apelido: string,
  postos: readonly Posto[],
): Posto | null {
  const alvo = normalizarApelidoDePosto(apelido)
  if (alvo === '') return null
  return (
    postos.find((posto) => normalizarApelidoDePosto(posto.apelido) === alvo) ??
    null
  )
}
