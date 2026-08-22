/**
 * O **único** caminho autorizado para tirar mensagem de erro pego em `catch`
 * (13.8).
 *
 * **Existe por um defeito que só o teste ponta a ponta pegou.** O que
 * `.from()` e `.rpc()` do `supabase-js` devolvem em `error` **não é instância
 * de `Error`**: é objeto literal com `message`, `code`, `details` e `hint`. E a
 * biblioteca exporta uma classe chamada `PostgrestError` que *estende* `Error`,
 * o que faz o contrário parecer verdade — mas o valor que chega no runtime tem
 * `constructor: Object`. Quem confere a classe conclui que está tudo bem; quem
 * confere o valor descobre que não.
 *
 * A consequência era o `falha instanceof Error ? falha.message : 'genérico'`,
 * repetido em toda tela, cair sempre no genérico para erro vindo do Postgres.
 * O texto do `raise exception` era descartado no meio do caminho.
 *
 * O sintoma foi o pior possível: os três motivos de recusa de convite da 5.10
 * — inválido, expirado, já usado — chegavam na tela como "não foi possível
 * agora, confira sua conexão". A parte acionável da frase era exatamente a que
 * se perdia. No cadastro de veículo, apelido duplicado culpava a rede.
 *
 * **Por que uma função e não conserto caso a caso.** O defeito não foi
 * escrever a linha errada: foi a linha certa não existir em lugar nenhum, então
 * cada tela reinventou a mesma e todas erraram igual. Enquanto a extração for
 * um idioma copiado, a próxima tela copia a versão errada de novo. Aqui ela é
 * uma chamada, tem teste próprio, e o teste conhece a forma de verdade dos
 * erros — não a que a tipagem promete.
 *
 * `auth.*` é o caso que **não** tinha o problema: ele devolve `AuthApiError`,
 * que é `Error` de verdade. Passa por aqui do mesmo jeito, porque "está certo
 * por acaso" é o estado do qual a divergência volta.
 */

/**
 * A mensagem de qualquer coisa que caia num `catch`, com alternativa para
 * quando não houver nenhuma utilizável.
 *
 * A ordem das tentativas é a da especificidade: `Error` de verdade primeiro,
 * depois o objeto do PostgREST, depois string solta. `alternativa` é o que
 * sobra para falha de rede, que rejeita sem mensagem própria que sirva para
 * alguém ler.
 */
export function mensagemDoErro(falha: unknown, alternativa: string): string {
  if (falha instanceof Error && falha.message.trim() !== '') return falha.message

  // O erro do PostgREST: objeto literal, não instância de `Error`.
  if (typeof falha === 'object' && falha !== null && 'message' in falha) {
    const mensagem = (falha as { message: unknown }).message
    if (typeof mensagem === 'string' && mensagem.trim() !== '') return mensagem
  }

  if (typeof falha === 'string' && falha.trim() !== '') return falha

  return alternativa
}

/**
 * Embrulha a rejeição do Supabase num `Error` de verdade, para quem precisa
 * **lançar** em vez de exibir.
 *
 * Usada na fronteira da camada de dados, logo depois do `if (error !== null)`.
 * Com ela, o valor que sobe já é `Error` e carrega a mensagem — então quem der
 * `catch` mais acima acerta mesmo que esqueça o `mensagemDoErro`. As duas
 * juntas são as duas metades da mesma garantia, e é de propósito que haja
 * redundância: foi um caminho sem dono que produziu o defeito.
 */
export function comoErro(falha: unknown): Error {
  if (falha instanceof Error) return falha
  return new Error(mensagemDoErro(falha, 'Não foi possível completar a operação.'))
}
