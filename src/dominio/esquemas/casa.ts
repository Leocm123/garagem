import { z } from 'zod'

import {
  esquemaTimestamp,
  esquemaUuid,
  textoObrigatorio,
} from '@/dominio/esquemas/comum'

/**
 * Seção 4.1. A casa nunca nasce de um insert: quem cria é a função
 * `criar_casa` (13.4), que devolve o `casa_id`. Por isso não existe schema de
 * entrada com id — o formulário de onboarding manda só o nome.
 */
export const esquemaCasa = z.object({
  id: esquemaUuid,
  nome: textoObrigatorio(60),
  criada_em: esquemaTimestamp,
  atualizado_em: esquemaTimestamp,
})
export type Casa = z.infer<typeof esquemaCasa>

/** Entrada de `criar_casa` e da edição do nome pelo admin. */
export const esquemaNomeDaCasa = z.string().trim().min(1).max(60)
