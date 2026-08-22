import type { Session } from '@supabase/supabase-js'

import { cliente } from '@/dados/cliente'
import { comoErro } from '@/dados/erro'
import { limparBaseLocal, TABELAS_ESPELHADAS } from '@/dados/dexie'
import { esquecerSync } from '@/dados/sync/marcador'

/**
 * Autenticação (6.2) e as duas portas de entrada em uma casa (13.4).
 *
 * Google exclusivamente: sem gestão de senha, sem fluxo de recuperação. A
 * decisão está na seção 2 e o custo dela é depender do Google, que para uma
 * frota doméstica é aceitável.
 */

export async function entrarComGoogle(): Promise<void> {
  const supabase = await cliente()
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: window.location.origin },
  })
  // `auth.*` devolve `AuthApiError`, que já é `Error` — ao contrário do que
  // `.from()` e `.rpc()` devolvem. Passa por `comoErro` de todo jeito, porque
  // "certo por acaso" é o estado do qual a divergência volta (13.8).
  if (error !== null) throw comoErro(error)
}

/**
 * Sair apaga a base local. Sessão nova de outra pessoa não pode encontrar dado
 * da anterior no aparelho, e os marcadores de sync precisam ir junto: sem isso o
 * próximo login acharia que já sincronizou o que não tem.
 */
export async function sair(): Promise<void> {
  const supabase = await cliente()
  await supabase.auth.signOut()
  await limparBaseLocal()
  esquecerSync(TABELAS_ESPELHADAS)
}

export async function sessaoAtual(): Promise<Session | null> {
  const supabase = await cliente()
  const { data } = await supabase.auth.getSession()
  return data.session
}

/**
 * Avisa a cada mudança de sessão, incluindo a troca de token.
 *
 * Assíncrona porque o client chega por `import()` dinâmico. Devolve o
 * desligamento numa promessa, e quem chama precisa aguardá-la no cleanup: sem
 * isso, um componente que desmonta antes de o client carregar deixaria a
 * inscrição viva.
 */
export async function observarSessao(
  aoMudar: (sessao: Session | null) => void,
): Promise<() => void> {
  const supabase = await cliente()
  const { data } = supabase.auth.onAuthStateChange((_evento, sessao) => {
    aoMudar(sessao)
  })
  return () => data.subscription.unsubscribe()
}

/**
 * Cria a casa e o usuário admin na mesma transação (13.4). O nome do parâmetro
 * leva `p_` porque colidiria com o nome da coluna dentro da função.
 *
 * Devolve o `casa_id`. Não existe insert direto em `casa` nem em `usuario`:
 * entrar numa casa é regra de negócio, não insert, e liberar por policy
 * permitiria a qualquer autenticado que descobrisse um `casa_id` se inserir numa
 * casa alheia.
 */
export async function criarCasa(nome: string): Promise<string> {
  const supabase = await cliente()
  const { data, error } = await supabase.rpc('criar_casa', { p_nome: nome })
  if (error !== null) throw comoErro(error)
  return String(data)
}

/**
 * A outra porta (13.4, 5.10). O token vem do link, e quem o resolve é a função.
 *
 * O erro passa por `comoErro` porque a mensagem **é** a informação: a
 * `aceitar_convite` distingue inválido, expirado e já utilizado por texto, e é
 * `dominio/convite.ts` que a traduz para o convidado. Sem isso os três motivos
 * viram um só.
 */
export async function aceitarConvite(token: string): Promise<string> {
  const supabase = await cliente()
  const { data, error } = await supabase.rpc('aceitar_convite', {
    p_token: token,
  })
  if (error !== null) throw comoErro(error)
  return String(data)
}
