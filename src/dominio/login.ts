/**
 * A volta do login com Google quando ela volta com erro (6.2).
 *
 * **Existe por um defeito que aparecia como tela de login muda.** Quando o
 * callback do Supabase recusa o retorno do Google, ele manda o navegador de
 * volta para o app com `error`, `error_code` e `error_description` na URL — na
 * query, no fragmento, ou nos dois, conforme o ponto do Supabase Auth que
 * recusou. O `supabase-js` detecta esses parâmetros, mas só devolve o erro de
 * dentro da própria inicialização: ninguém o exibia, e a pessoa voltava para o
 * botão "Entrar com Google" sem saber que o login tinha falhado nem por quê.
 *
 * O caso mais comum é o login expirado. O Supabase dá **5 minutos** entre o
 * toque no botão e a volta do Google, e cada tentativa serve uma vez só. Tela
 * do Google esquecida aberta com o celular bloqueado, ou reaberta pelo botão
 * voltar, chega depois disso e é recusada.
 *
 * Função pura: recebe a URL, devolve o erro e a URL sem ele. Quem lê
 * `window.location` e reescreve o histórico é `app/erro-de-login.ts`.
 */

export type MotivoDoErroDeLogin = 'expirado' | 'cancelado' | 'desconhecido'

export interface ErroDeLogin {
  motivo: MotivoDoErroDeLogin
  /**
   * O `error_code` do Supabase, ou o `error` quando não houver código. Vai para
   * a tela em letra miúda: é o que permite diagnosticar um relato de "deu erro
   * no login" sem ter que reproduzir.
   */
  codigo: string
}

/**
 * Os parâmetros que o Supabase Auth acrescenta ao redirecionar com erro. O
 * `sb` é um marcador sem valor que ele põe junto, e sai na limpeza para não
 * sobrar `?sb` na barra de endereços.
 */
const PARAMETROS_DE_ERRO = ['error', 'error_code', 'error_description', 'sb'] as const

/**
 * O erro que veio na URL, se veio, e a URL sem os parâmetros dele.
 *
 * Devolve `null` quando a URL não traz erro de login — inclusive na volta bem
 * sucedida, que traz `?code=` e é assunto do `supabase-js`. Nenhum parâmetro
 * fora de `PARAMETROS_DE_ERRO` é tocado, e é isso que mantém o `code` intacto
 * para a troca por sessão.
 */
export function erroDoRetornoDoLogin(
  href: string,
): { erro: ErroDeLogin; urlLimpa: string } | null {
  let url: URL
  try {
    url = new URL(href)
  } catch {
    return null
  }

  const doFragmento = new URLSearchParams(url.hash.replace(/^#/, ''))

  // A query tem precedência sobre o fragmento, como no próprio `supabase-js`.
  const ler = (chave: string): string | null =>
    url.searchParams.get(chave) ?? doFragmento.get(chave)

  const erro = ler('error')
  const codigo = ler('error_code')
  const descricao = ler('error_description')
  if (erro === null && codigo === null && descricao === null) return null

  for (const chave of PARAMETROS_DE_ERRO) {
    url.searchParams.delete(chave)
    doFragmento.delete(chave)
  }
  const restoDoFragmento = doFragmento.toString()
  url.hash = restoDoFragmento === '' ? '' : `#${restoDoFragmento}`

  return {
    erro: {
      motivo: motivoDoErroDeLogin(erro, codigo),
      codigo: codigo ?? erro ?? 'sem_codigo',
    },
    urlLimpa: url.toString(),
  }
}

/**
 * O motivo, a partir do que o Supabase mandou.
 *
 * Tudo que fala de `state` é a mesma coisa vista de pontos diferentes do
 * Supabase Auth — `bad_oauth_state`, `flow_state_expired`,
 * `flow_state_not_found`, `oauth_client_state_expired` e parentes: a tentativa
 * venceu ou já tinha sido usada. Para quem está na tela a ação é uma só, tentar
 * de novo, então o casamento é pelo termo comum e não pela lista, que o
 * Supabase pode aumentar.
 *
 * `access_denied` é o próprio Google: a pessoa cancelou ou negou o
 * consentimento.
 */
function motivoDoErroDeLogin(
  erro: string | null,
  codigo: string | null,
): MotivoDoErroDeLogin {
  if (codigo !== null && codigo.includes('state')) return 'expirado'
  if (erro === 'access_denied' || codigo === 'access_denied') return 'cancelado'
  return 'desconhecido'
}

/** A frase da tela de login. Cada uma diz o que aconteceu e o que fazer. */
export function textoDoErroDeLogin(motivo: MotivoDoErroDeLogin): string {
  switch (motivo) {
    case 'expirado':
      return 'O login expirou antes de terminar. Toque em Entrar com Google de novo e escolha a conta logo em seguida.'
    case 'cancelado':
      return 'O login foi cancelado no Google. Toque em Entrar com Google para tentar de novo.'
    case 'desconhecido':
      return 'Não deu para entrar com o Google. Tente de novo.'
  }
}
