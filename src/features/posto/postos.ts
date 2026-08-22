import { cliente } from '@/dados/cliente'
import { comoErro } from '@/dados/erro'
import { sincronizar } from '@/dados/sync'
import {
  esquemaEntradaDePosto,
  type EntradaDePosto,
  type Posto,
} from '@/dominio'

/**
 * As escritas de `posto` da 5.9 e da 4.4, num lugar só.
 *
 * Existem dois caminhos de criação e eles são a mesma escrita: a opção "Outro"
 * do formulário de abastecimento (5.9), disponível a qualquer membro pela 3.2, e
 * o cadastro direto do gerenciamento em Ajustes (6.8), de admin. Deixar cada
 * tela montar o seu insert seria a mesma regra em dois lugares, e a 4.4 tem
 * regra suficiente — normalização, aviso de semelhante, favorito — para que
 * divergir custe.
 *
 * **Escrita direta, sem outbox.** A 7.4 exige conexão para posto, como para
 * veículo e membro: são operações raras e evitar o outbox nelas elimina uma
 * classe inteira de conflito. A mensagem de erro diz isso, porque no posto de
 * gasolina com sinal ruim a pessoa precisa saber que o abastecimento salva e o
 * posto não.
 *
 * Não há função de exclusão de propósito. A 4.4 manda arquivar a duplicata, e
 * não existe policy de delete em tabela nenhuma (13.5).
 */

/** Fica em `catch` de tela: a 7.4 é a explicação, não um detalhe interno. */
const SEM_CONEXAO = 'Não foi possível salvar. Cadastro de posto precisa de conexão (7.4).'

function mensagem(falha: unknown): string {
  // `comoErro` já garantiu `Error` nas rejeições do Supabase; o que sobra aqui
  // é falha de rede, que não tem mensagem própria útil.
  return falha instanceof Error ? falha.message : SEM_CONEXAO
}

/**
 * Cria o posto e devolve a linha gravada, porque quem chama da opção "Outro"
 * precisa do `id` para selecioná-lo no abastecimento que está sendo montado.
 *
 * O `select().single()` não é conveniência: sem ele a tela teria que procurar o
 * posto recém-criado por apelido no Dexie depois do sync, e apelido não é
 * único (4.4).
 */
export async function criarPosto(
  casaId: string,
  entrada: EntradaDePosto,
): Promise<Posto> {
  const candidato = esquemaEntradaDePosto.safeParse(entrada)
  if (!candidato.success) {
    throw new Error(candidato.error.issues[0]?.message ?? 'Dados inválidos.')
  }

  try {
    const supabase = await cliente()
    const { data, error } = await supabase
      .from('posto')
      .insert({ ...candidato.data, casa_id: casaId })
      .select()
      .single()
    if (error !== null) throw comoErro(error)

    await sincronizar()
    return data as Posto
  } catch (falha) {
    throw new Error(mensagem(falha))
  }
}

/**
 * Renomear, trocar bandeira ou promover a favorito. Só admin, pela 3.1 e pela
 * policy `posto_alterar` — o cliente não decide isso, a RLS decide (13.1).
 *
 * `casa_id` não vai no update: é imutável, e mandar de novo só pediria recusa.
 */
export async function alterarPosto(
  id: string,
  campos: Partial<EntradaDePosto>,
): Promise<void> {
  try {
    const supabase = await cliente()
    const { error } = await supabase.from('posto').update(campos).eq('id', id)
    if (error !== null) throw comoErro(error)
    await sincronizar()
  } catch (falha) {
    throw new Error(mensagem(falha))
  }
}

/** Arquivar e desarquivar, que é o par que a 5.8 exige para veículo e a 4.4 para posto. */
export async function alternarArquivoDePosto(posto: Posto): Promise<void> {
  try {
    const supabase = await cliente()
    const { error } = await supabase
      .from('posto')
      .update({
        arquivado_em: posto.arquivado_em === null ? new Date().toISOString() : null,
      })
      .eq('id', posto.id)
    if (error !== null) throw comoErro(error)
    await sincronizar()
  } catch (falha) {
    throw new Error(mensagem(falha))
  }
}
