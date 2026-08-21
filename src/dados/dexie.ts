import Dexie, { type EntityTable } from 'dexie'

import type {
  Abastecimento,
  Casa,
  Posto,
  Usuario,
  Veiculo,
} from '@/dominio'
import type { OperacaoDoOutbox } from '@/dados/sync/outbox'
import type { LinhaEmQuarentena } from '@/dados/sync/quarentena'

/**
 * A base local, que é a **fonte de verdade da interface** (13.3).
 *
 * A regra inviolável: nenhum componente lê da rede. Todo componente lê daqui
 * via `useLiveQuery`, o sync escreve aqui, e a interface reage sozinha. Isso
 * elimina spinner, estado de carregamento e tratamento de erro de rede
 * espalhado pelos componentes, e é o que faz o app funcionar offline sem
 * código condicional em cada tela.
 *
 * Espelha as cinco tabelas sincronizadas da 13.6, mais o `outbox`. `convite`
 * fica fora: é operação online e rara, e não alimenta tela nenhuma. `casa`
 * entra mesmo sendo uma linha só, porque o nome dela aparece no cabeçalho do
 * relatório PDF (9.2), que precisa funcionar offline.
 *
 * Os valores guardados aqui são os **inteiros da menor unidade** da 4.5. Quem
 * traduz de e para o `numeric` do Postgres é o mapper do sync, e mais ninguém.
 */

/**
 * Índices, e o que ficou de fora de propósito.
 *
 * O IndexedDB **não indexa `null`**: linha com a chave nula simplesmente não
 * entra no índice. Por isso `deletado_em`, `arquivado_em` e `removido_em` não
 * são indexados — um índice em que só as linhas excluídas aparecem seria uma
 * armadilha, porque a consulta que interessa é sempre a das linhas vivas. Esse
 * filtro é feito em memória, o que é barato: a frota é de quatro pessoas e
 * algumas centenas de registros por ano.
 *
 * `atualizado_em` é indexado nas cinco tabelas porque o pull é incremental por
 * ele (13.6). `[veiculo_id+data]` serve o detalhe do veículo (6.6) e os
 * cálculos por veículo; `data` sozinho serve o histórico (6.7) e o recorte
 * mensal do dashboard (6.4).
 */
const ESQUEMA = {
  casa: 'id, atualizado_em',
  usuario: 'id, casa_id, atualizado_em',
  veiculo: 'id, casa_id, atualizado_em',
  posto: 'id, casa_id, atualizado_em',
  abastecimento:
    'id, casa_id, data, veiculo_id, pagante_id, atualizado_em, [veiculo_id+data]',
  outbox: 'id, criado_local_em, tabela',
  quarentena: 'chave, tabela',
} as const

const baseLocal = new Dexie('garagem') as Dexie & {
  casa: EntityTable<Casa, 'id'>
  usuario: EntityTable<Usuario, 'id'>
  veiculo: EntityTable<Veiculo, 'id'>
  posto: EntityTable<Posto, 'id'>
  abastecimento: EntityTable<Abastecimento, 'id'>
  outbox: EntityTable<OperacaoDoOutbox, 'id'>
  quarentena: EntityTable<LinhaEmQuarentena, 'chave'>
}

baseLocal.version(1).stores(ESQUEMA)

export const base = baseLocal

/** As cinco tabelas espelhadas, na ordem em que o pull as visita. */
export const TABELAS_ESPELHADAS = [
  'casa',
  'usuario',
  'veiculo',
  'posto',
  'abastecimento',
] as const

export type TabelaEspelhada = (typeof TABELAS_ESPELHADAS)[number]

/**
 * Apaga e recria a base local. Serve ao teste e ao "sair" dos Ajustes (6.8):
 * sessão nova de outra pessoa não pode encontrar dado da anterior.
 */
export async function limparBaseLocal(): Promise<void> {
  await base.transaction(
    'rw',
    [
      base.casa,
      base.usuario,
      base.veiculo,
      base.posto,
      base.abastecimento,
      base.outbox,
      base.quarentena,
    ],
    async () => {
      await Promise.all([
        base.casa.clear(),
        base.usuario.clear(),
        base.veiculo.clear(),
        base.posto.clear(),
        base.abastecimento.clear(),
        base.outbox.clear(),
        base.quarentena.clear(),
      ])
    },
  )
}
