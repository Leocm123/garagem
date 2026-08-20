import { z } from 'zod'

import {
  esquemaTimestamp,
  esquemaUuid,
  textoObrigatorio,
} from '@/dominio/esquemas/comum'
import { esquemaPapelUsuario } from '@/dominio/esquemas/enums'

/**
 * Seção 4.2. `id` é igual ao `auth.users.id` (13.4), então é o mesmo uuid que
 * as policies comparam com `auth.uid()`.
 *
 * `casa_id` é obrigatório e não existe usuário com casa nula: o critério de
 * "não pertence a nenhuma casa" da 6.2 é a **ausência da linha**, não uma
 * coluna vazia. Quem sai da casa recebe `removido_em`, nunca um delete, para
 * que o histórico dele continue íntegro (3.3).
 */
export const esquemaUsuario = z.object({
  id: esquemaUuid,
  casa_id: esquemaUuid,
  email: z.string().min(3).max(320),
  nome: textoObrigatorio(60),
  foto_url: z.string().nullable(),
  papel: esquemaPapelUsuario,
  criado_em: esquemaTimestamp,
  atualizado_em: esquemaTimestamp,
  removido_em: esquemaTimestamp.nullable(),
})
export type Usuario = z.infer<typeof esquemaUsuario>

/**
 * O único update que o próprio usuário pode fazer em si (4.2). `email` vem do
 * Google e não é editável; `papel` e `removido_em` são de admin e são
 * barrados por trigger, não por este schema.
 */
export const esquemaPerfilDoUsuario = z.object({
  nome: z.string().trim().min(1).max(60),
  foto_url: z.string().trim().nullable(),
})
export type PerfilDoUsuario = z.infer<typeof esquemaPerfilDoUsuario>

/** Um usuário removido não é membro nem admin de nada (13.5). */
export function usuarioEstaAtivo(usuario: Usuario): boolean {
  return usuario.removido_em === null
}
