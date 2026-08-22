import { PARAMETRO_DE_CONVITE, tokenDoTexto } from '@/dominio'

/**
 * O token do convite entre a abertura do link e o fim do login.
 *
 * **Existe por causa do desvio do OAuth.** O convidado abre
 * `.../?convite=TOKEN`, e a primeira coisa que ele precisa fazer é entrar com o
 * Google (5.10). O `signInWithOAuth` manda o navegador para o Google e volta
 * para `window.location.origin` — sem query. Sem guardar o token antes de sair,
 * ele se perde no caminho e o convidado volta para um app que não sabe mais que
 * havia convite.
 *
 * Guardado no `localStorage` e não no `sessionStorage` de propósito: no iPhone o
 * fluxo do Google pode voltar em outra aba, e `sessionStorage` não atravessa
 * isso. O preço é o token sobreviver ao fechamento do navegador, e é por isso
 * que `esquecer` é chamado em todo desfecho — aceito, recusado, ou app aberto
 * por alguém que já tem casa.
 *
 * A URL é limpa na captura. Deixar o token na barra de endereços faria o
 * recarregamento tentar aceitar de novo um convite já usado, e colocaria uma
 * credencial no histórico do navegador e em qualquer captura de tela.
 */

const CHAVE = 'garagem.convite-pendente'

/**
 * Lê `?convite=` da URL, guarda o token e limpa a barra de endereços.
 *
 * Chamada no `main.tsx`, antes de o React montar: ela precisa acontecer antes de
 * qualquer coisa que possa navegar, e é idempotente.
 *
 * O `try` não é decoração. `localStorage` lança em navegador com dado de site
 * bloqueado e em janela privada de algumas versões do Safari, e um convite que
 * não pode ser guardado não deve impedir o app de abrir — a tela de "tenho um
 * convite" ainda aceita o link colado à mão.
 */
export function capturarConviteDaUrl(): void {
  try {
    const url = new URL(window.location.href)
    const bruto = url.searchParams.get(PARAMETRO_DE_CONVITE)
    if (bruto === null) return

    url.searchParams.delete(PARAMETRO_DE_CONVITE)
    window.history.replaceState(null, '', url.toString())

    const token = tokenDoTexto(bruto)
    if (token !== null) window.localStorage.setItem(CHAVE, token)
  } catch {
    // Sem armazenamento não há convite pendente, e o app abre igual.
  }
}

export function convitePendente(): string | null {
  try {
    return window.localStorage.getItem(CHAVE)
  } catch {
    return null
  }
}

export function esquecerConvitePendente(): void {
  try {
    window.localStorage.removeItem(CHAVE)
  } catch {
    // Nada a fazer: se não dá para escrever, também não havia o que guardar.
  }
}
