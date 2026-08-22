import { cliente } from '@/dados/cliente'
import { comoErro } from '@/dados/erro'
import { sincronizar } from '@/dados/sync'
import { PARAMETRO_DE_CONVITE } from '@/dominio'

/**
 * As escritas de membro e de convite da 6.8, 5.10 e 3.3.
 *
 * **Nada aqui é fronteira de segurança.** Quem decide se um admin pode remover
 * alguém é a policy `usuario_alterar` mais o trigger
 * `usuario_protege_privilegios`, e é o trigger que garante a regra do último
 * admin da 3.3. Estas funções existem para a tela ter uma mensagem de erro
 * legível, não para autorizar (13.1).
 */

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
 * **O token não é gerado aqui.** A 4.6 diz "gerado no banco", e a coluna tem
 * `default replace(gen_random_uuid()::text, '-', '')` — o insert omite `token` e
 * o lê de volta. Gerar no cliente funcionaria, porque
 * `crypto.getRandomValues` é gerador criptográfico, mas colocaria a credencial
 * de entrada na casa sob controle de quem chama, e a 13.1 é explícita em que o
 * que vale mora no banco. `expira_em` também é do banco, pela mesma razão: sete
 * dias é regra da 5.10, não preferência de cliente.
 *
 * Ler o token de volta é o único `select` de `convite` que o app faz, e ele é
 * permitido pela policy `convite_ler` porque quem chama é admin. Fora disso, o
 * `convite` está fora do espelho do Dexie de propósito (4.6): listar convites
 * pendentes exigiria a interface ler da rede, o que este projeto não faz. A 6.8
 * pede gerar e remover, não inventariar — e sem policy de update não haveria
 * revogação para a lista oferecer.
 */
export async function gerarConvite(
  casaId: string,
  criadoPorId: string,
): Promise<string> {
  const supabase = await cliente()
  const { data, error } = await supabase
    .from('convite')
    .insert({ casa_id: casaId, criado_por_id: criadoPorId })
    .select('token')
    .single()
  if (error !== null) throw comoErro(error)

  return `${window.location.origin}/?${PARAMETRO_DE_CONVITE}=${String(data.token)}`
}
