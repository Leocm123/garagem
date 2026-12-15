import { erroDoRetornoDoLogin, type ErroDeLogin } from '@/dominio'

/**
 * O erro da volta do login, entre a abertura da página e a tela de login.
 *
 * Capturado no `main.tsx`, antes de o React montar e antes de o client do
 * Supabase carregar. Com a URL já limpa, o `supabase-js` não vê o erro: ele só
 * o devolveria de dentro da própria inicialização, onde ninguém o exibe, e a
 * leitura fica num lugar só. A limpeza também impede que recarregar a página
 * mostre de novo um erro que já passou.
 *
 * Em memória, e não no `localStorage`: o erro só faz sentido na carga da
 * página que voltou do Supabase.
 */

let pendente: ErroDeLogin | null = null

export function capturarErroDeLoginDaUrl(): void {
  const resultado = erroDoRetornoDoLogin(window.location.href)
  if (resultado === null) return

  pendente = resultado.erro
  try {
    window.history.replaceState(null, '', resultado.urlLimpa)
  } catch {
    // URL suja é estética; o erro já foi guardado.
  }
}

/**
 * Leitura sem consumo, para servir de inicializador de `useState`: no
 * StrictMode o React chama o inicializador duas vezes, e uma leitura que
 * consumisse devolveria `null` na segunda.
 */
export function erroDeLoginPendente(): ErroDeLogin | null {
  return pendente
}

/**
 * Chamada quando a tela de login já guardou o erro no próprio estado, ou numa
 * tentativa nova. Sem isso, sair da conta mais tarde voltaria para o login
 * mostrando o erro de uma tentativa antiga.
 */
export function esquecerErroDeLogin(): void {
  pendente = null
}
