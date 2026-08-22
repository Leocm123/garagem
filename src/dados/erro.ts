/**
 * Transforma o que o Supabase rejeita num `Error` de verdade.
 *
 * **Existe por um defeito que só o teste ponta a ponta pegou.** O
 * `PostgrestError` do `supabase-js` é um objeto simples — `{ message, code,
 * details, hint }` — e **não** é instância de `Error`. Então o
 * `falha instanceof Error ? falha.message : 'genérico'` que a interface usa em
 * todo lugar caía sempre no genérico para erro vindo do Postgres, e a mensagem
 * do `raise exception` era descartada no caminho.
 *
 * O sintoma foi o pior possível: os três motivos de recusa de convite da 5.10
 * — inválido, expirado, já usado — chegavam na tela como "não foi possível
 * agora, confira sua conexão". A mensagem estava certa no banco, a tradução
 * estava certa e testada em `dominio/convite.ts`, e o que se perdia era o
 * pedaço entre as duas. Unidade não via, porque unidade testa a tradução com a
 * string na mão.
 *
 * Toda escrita que dependa da mensagem do banco para dizer algo útil passa por
 * aqui antes de sair da camada de dados. Assim o `instanceof Error` da tela
 * volta a ser verdade, e o `catch` de quem chama não precisa conhecer a forma
 * do erro do PostgREST.
 */
export function comoErro(falha: unknown): Error {
  if (falha instanceof Error) return falha

  if (typeof falha === 'object' && falha !== null && 'message' in falha) {
    const mensagem = (falha as { message: unknown }).message
    if (typeof mensagem === 'string' && mensagem.trim() !== '') {
      return new Error(mensagem)
    }
  }

  return new Error('Não foi possível completar a operação.')
}
