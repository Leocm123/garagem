import { cliente } from '@/dados/cliente'
import { comoErro } from '@/dados/erro'
import { sincronizar } from '@/dados/sync'

/**
 * As escritas de membro e de convite da 6.8, 5.10 e 3.3.
 *
 * **Nada aqui é fronteira de segurança.** Quem decide se um admin pode remover
 * alguém é a policy `usuario_alterar` mais o trigger
 * `usuario_protege_privilegios`, e é o trigger que garante a regra do último
 * admin da 3.3. Estas funções existem para a tela ter uma mensagem de erro
 * legível, não para autorizar (13.1).
 */

/** Dias de validade do token, pela 5.10. */
const DIAS_DE_VALIDADE = 7

/**
 * Remover membro é `removido_em`, nunca delete.
 *
 * A 3.3 exige que os abastecimentos dele permaneçam no histórico com o nome
 * preservado, e é por isso que a linha fica: o histórico aponta para ela. Não
 * existe policy de delete em `usuario` de qualquer forma (13.5).
 *
 * A regra do último admin não é verificada aqui. O trigger a verifica com a
 * casa travada, e duplicá-la no cliente seria a mesma regra em dois lugares —
 * com a versão do cliente correndo contra uma leitura que pode estar velha.
 */
export async function removerMembro(id: string): Promise<void> {
  const supabase = await cliente()
  const { error } = await supabase
    .from('usuario')
    .update({ removido_em: new Date().toISOString() })
    .eq('id', id)
  if (error !== null) throw comoErro(error)
  await sincronizar()
}

/** Perfil da 6.8: só `nome` e `foto_url`, os únicos campos que o próprio altera (4.2). */
export async function salvarPerfil(
  id: string,
  campos: { nome: string; foto_url: string | null },
): Promise<void> {
  const supabase = await cliente()
  const { error } = await supabase.from('usuario').update(campos).eq('id', id)
  if (error !== null) throw comoErro(error)
  await sincronizar()
}

/**
 * Gera o convite da 5.10 e devolve o link pronto para compartilhar.
 *
 * O token sai de `crypto.getRandomValues`, que é gerador criptográfico do
 * próprio navegador — 32 bytes em hexadecimal, o dobro do mínimo que o
 * `esquemaConvite` exige. Gerar no cliente é seguro porque o segredo é a
 * aleatoriedade, não o lugar; o que **não** poderia estar no cliente é a
 * decisão de quem tem direito a criar, e essa está na policy `convite_criar`,
 * que exige `eh_admin()` e `criado_por_id = auth.uid()`.
 *
 * A linha criada não é lida de volta em nenhum lugar. O `convite` está fora do
 * espelho do Dexie de propósito (4.6), e listar convites pendentes exigiria a
 * interface ler da rede, o que este projeto não faz. A 6.8 pede gerar e
 * remover, não inventariar — e sem policy de update não haveria revogação para
 * a lista oferecer.
 */
export async function gerarConvite(
  casaId: string,
  criadoPorId: string,
): Promise<string> {
  const bytes = crypto.getRandomValues(new Uint8Array(32))
  const token = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')

  const expira = new Date()
  expira.setDate(expira.getDate() + DIAS_DE_VALIDADE)

  const supabase = await cliente()
  const { error } = await supabase.from('convite').insert({
    casa_id: casaId,
    token,
    expira_em: expira.toISOString(),
    criado_por_id: criadoPorId,
  })
  if (error !== null) throw comoErro(error)

  return `${window.location.origin}/?convite=${token}`
}
