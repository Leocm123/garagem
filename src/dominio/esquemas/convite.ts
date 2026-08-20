import { z } from 'zod'

import { esquemaTimestamp, esquemaUuid } from '@/dominio/esquemas/comum'

/**
 * Seção 4.6. Fica fora do espelho do Dexie: é operação online e rara, e não
 * alimenta nenhuma tela offline (13.6).
 *
 * O convidado **nunca lê esta tabela**. Quem resolve o token é a função
 * `aceitar_convite` (13.4), que roda como `security definer`. O schema serve
 * para a tela de membros do admin, que lista os convites da própria casa.
 */
export const esquemaConvite = z.object({
  id: esquemaUuid,
  casa_id: esquemaUuid,
  token: z.string().min(32),
  expira_em: esquemaTimestamp,
  usado_em: esquemaTimestamp.nullable(),
  usado_por_id: esquemaUuid.nullable(),
  criado_por_id: esquemaUuid,
  criado_em: esquemaTimestamp,
})
export type Convite = z.infer<typeof esquemaConvite>

/**
 * As duas condições de validade da 4.6, na mesma ordem em que
 * `aceitar_convite` as verifica. Aqui é só para a tela do admin marcar o
 * convite como expirado; a verificação que vale acontece dentro da função,
 * com o convite travado por `for update`.
 */
export function conviteEstaValido(convite: Convite, agora: Date = new Date()): boolean {
  return convite.usado_em === null && Date.parse(convite.expira_em) > agora.getTime()
}
