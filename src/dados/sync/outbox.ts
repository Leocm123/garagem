import { base } from '@/dados/dexie'

/**
 * A fila de operações pendentes da 7.1 e da 13.6.
 *
 * Só `abastecimento` passa por aqui. Veículo, posto e membro exigem conexão
 * (7.4) e são escritos direto no Supabase, com o Dexie atualizado pelo pull
 * seguinte — o que elimina uma classe inteira de conflito em troca de uma
 * restrição que ninguém sente, porque cadastrar veículo é raro.
 */
export type OperacaoDoOutbox = {
  /** Uuid da própria operação, não do registro. */
  id: string
  /**
   * A 13.6 define os dois tipos. Na v1 só `upsert` é enfileirado: exclusão é
   * soft delete, portanto um update em `deletado_em`, e delete físico não
   * existe nem teria policy que o permitisse (13.5).
   */
  tipo: 'upsert' | 'delete'
  tabela: 'abastecimento'
  /** A linha já convertida para o formato do servidor pelo mapper. */
  payload: Record<string, unknown>
  /** Relógio local, e serve só para ordenar a fila. */
  criado_local_em: string
  tentativas: number
  /** Última falha de regra, para a interface poder mostrar (13.6). */
  erro: string | null
}

/**
 * Enfileira uma operação. Recebe a transação do chamador porque gravar no
 * Dexie e enfileirar precisam ser atômicos: uma linha local sem operação
 * correspondente nunca chegaria ao servidor, e ninguém perceberia.
 */
export function operacaoDeUpsert(
  id: string,
  payload: Record<string, unknown>,
  agora: string,
): OperacaoDoOutbox {
  return {
    id,
    tipo: 'upsert',
    tabela: 'abastecimento',
    payload,
    criado_local_em: agora,
    tentativas: 0,
    erro: null,
  }
}

/** A fila na ordem em que o push deve drená-la (13.6). */
export function filaPendente(): Promise<OperacaoDoOutbox[]> {
  return base.outbox.orderBy('criado_local_em').toArray()
}

/**
 * Os ids de registro que têm operação pendente. A interface usa para o
 * indicador discreto de "ainda não sincronizado" na linha do histórico (7.3), e
 * o pull usa para não sobrescrever uma edição local que ainda não subiu.
 */
export async function idsPendentes(): Promise<Set<string>> {
  const fila = await base.outbox.toArray()
  return new Set(fila.map((operacao) => String(operacao.payload.id)))
}

export async function removerOperacao(id: string): Promise<void> {
  await base.outbox.delete(id)
}

/**
 * Marca a falha na operação sem removê-la. Erro de regra é definitivo — o
 * servidor vai recusar de novo — mas a operação fica na fila para a interface
 * poder mostrar o que aconteceu e para a pessoa poder corrigir o registro.
 */
export async function registrarFalha(
  id: string,
  erro: string,
): Promise<void> {
  await base.outbox
    .where('id')
    .equals(id)
    .modify((operacao) => {
      operacao.tentativas += 1
      operacao.erro = erro
    })
}

/** Conta tentativa de falha de rede, que é transitória e será repetida. */
export async function registrarTentativa(id: string): Promise<void> {
  await base.outbox
    .where('id')
    .equals(id)
    .modify((operacao) => {
      operacao.tentativas += 1
    })
}
