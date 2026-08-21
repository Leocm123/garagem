import { createContext, useContext } from 'react'

import type { Usuario } from '@/dominio'

/**
 * O estado de sessão da 6.2, e é ele que decide entre login, onboarding e
 * Início.
 *
 * O critério de "pertence a uma casa" é a **existência da linha em `usuario`**
 * (4.2), e essa linha é lida do Dexie, não da rede: o sync a traz no primeiro
 * pull, e a 13.3 não abre exceção para componente ler do Supabase.
 *
 * Daí a fase `primeiro-sync`. Sem linha local e sem nunca ter sincronizado, não
 * se sabe se a pessoa não tem casa ou se o app só não teve chance de descobrir.
 * Mandar para o onboarding nesse estado seria oferecer "criar casa" para quem já
 * tem uma, e criar casa é irreversível na v1 — um usuário pertence a exatamente
 * uma casa. Melhor esperar a primeira sincronização, que também é coerente com a
 * 7.4: entrar numa casa exige conexão.
 */
export type Sessao =
  | { fase: 'carregando' }
  | { fase: 'sem-sessao' }
  | { fase: 'primeiro-sync'; idDeAuth: string }
  | { fase: 'sem-casa'; idDeAuth: string }
  | { fase: 'pronta'; usuario: Usuario }

export const contextoDeSessao = createContext<Sessao>({ fase: 'carregando' })

export function useSessao(): Sessao {
  return useContext(contextoDeSessao)
}

/**
 * O contexto de escrita que a camada de sync exige (13.6). Só existe na fase
 * `pronta`, e é o tipo que garante que nenhum formulário grave sem casa e sem
 * autor.
 */
export function useContextoDeEscrita(): { casa_id: string; usuario_id: string } | null {
  const sessao = useSessao()
  if (sessao.fase !== 'pronta') return null
  return { casa_id: sessao.usuario.casa_id, usuario_id: sessao.usuario.id }
}

