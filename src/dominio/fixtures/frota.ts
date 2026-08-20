import type { Abastecimento } from '@/dominio/esquemas/abastecimento'
import type { Casa } from '@/dominio/esquemas/casa'
import type { Posto } from '@/dominio/esquemas/posto'
import type { Usuario } from '@/dominio/esquemas/usuario'
import type { Veiculo } from '@/dominio/esquemas/veiculo'

/**
 * A frota real da casa, em dados: um flex, um gasolina, um diesel e uma moto,
 * com três meses de abastecimento.
 *
 * Serve três coisas, e é por isso que mora no domínio e não numa pasta de
 * teste: os testes desta fase, a população de tela das fases seguintes, e o
 * teste de sync da fase 2, que precisa de um conjunto com soft delete dentro.
 *
 * O que cada veículo exercita:
 *
 * - **Civic** — parcial no meio do intervalo, registro sem odômetro, e um
 *   abastecimento de etanol num veículo flex (5.2). Consumo aproximado
 * - **Onix** — um intervalo válido e outro descartado, por causa de um
 *   abastecimento sem litros no meio (5.3). Tem também o registro deletado
 * - **Hilux** — dois intervalos exatos, sem parcial. Consumo não aproximado
 * - **Moto** — um único tanque cheio, então consumo é `null` e o bloco não
 *   aparece, que é o critério de aceite 12.6
 *
 * Todos os números estão nas unidades inteiras da 4.5: `valor_total` em
 * centavos, `litros` em mililitros, `preco_litro` em milirreais por litro,
 * `odometro` em quilômetros. `preco_litro` de cada linha é exatamente o que
 * `derivar` produz a partir do valor e dos litros dela, e existe um teste que
 * afirma isso linha por linha.
 *
 * Os uuid são determinísticos e legíveis no lugar de aleatórios, para que uma
 * falha de teste aponte o registro: `1…` usuário, `2…` veículo, `3…` posto,
 * `4…` abastecimento. Continuam uuid válidos, com a versão e a variante nos
 * lugares certos.
 */

export const ID_CASA = '00000000-0000-4000-8000-000000000001'

export const ID_LEONARDO = '10000000-0000-4000-8000-000000000001'
export const ID_PAI = '10000000-0000-4000-8000-000000000002'
export const ID_MAE = '10000000-0000-4000-8000-000000000003'
export const ID_ANA = '10000000-0000-4000-8000-000000000004'

export const ID_CIVIC = '20000000-0000-4000-8000-000000000001'
export const ID_ONIX = '20000000-0000-4000-8000-000000000002'
export const ID_HILUX = '20000000-0000-4000-8000-000000000003'
export const ID_MOTO = '20000000-0000-4000-8000-000000000004'

export const ID_POSTO_SHELL = '30000000-0000-4000-8000-000000000001'
export const ID_POSTO_IPIRANGA = '30000000-0000-4000-8000-000000000002'
export const ID_POSTO_DO_ZE = '30000000-0000-4000-8000-000000000003'

const CRIACAO = '2026-05-30T13:00:00.000Z'

export const CASA: Casa = {
  id: ID_CASA,
  nome: 'Casa dos Moreno',
  criada_em: CRIACAO,
  atualizado_em: CRIACAO,
}

export const USUARIOS: Usuario[] = [
  {
    id: ID_LEONARDO,
    casa_id: ID_CASA,
    email: 'leonardo@exemplo.com',
    nome: 'Leonardo',
    foto_url: null,
    papel: 'admin',
    criado_em: CRIACAO,
    atualizado_em: CRIACAO,
    removido_em: null,
  },
  {
    id: ID_PAI,
    casa_id: ID_CASA,
    email: 'pai@exemplo.com',
    nome: 'Pai',
    foto_url: null,
    papel: 'membro',
    criado_em: '2026-05-30T13:20:00.000Z',
    atualizado_em: '2026-05-30T13:20:00.000Z',
    removido_em: null,
  },
  {
    id: ID_MAE,
    casa_id: ID_CASA,
    email: 'mae@exemplo.com',
    nome: 'Mãe',
    foto_url: null,
    papel: 'membro',
    criado_em: '2026-05-30T13:25:00.000Z',
    atualizado_em: '2026-05-30T13:25:00.000Z',
    removido_em: null,
  },
  {
    id: ID_ANA,
    casa_id: ID_CASA,
    email: 'ana@exemplo.com',
    nome: 'Ana',
    foto_url: null,
    papel: 'membro',
    criado_em: '2026-05-30T13:30:00.000Z',
    atualizado_em: '2026-05-30T13:30:00.000Z',
    removido_em: null,
  },
]

export const VEICULOS: Veiculo[] = [
  {
    id: ID_CIVIC,
    casa_id: ID_CASA,
    apelido: 'Civic do pai',
    tipo: 'carro',
    cor: 'azul',
    combustiveis_aceitos: ['gasolina', 'etanol'],
    combustivel_padrao: 'gasolina',
    marca: 'Honda',
    modelo: 'Civic',
    ano: 2019,
    placa: 'RTA1B23',
    arquivado_em: null,
    criado_em: CRIACAO,
    atualizado_em: CRIACAO,
  },
  {
    id: ID_ONIX,
    casa_id: ID_CASA,
    apelido: 'Onix da mãe',
    tipo: 'carro',
    cor: 'verde',
    combustiveis_aceitos: ['gasolina'],
    combustivel_padrao: 'gasolina',
    marca: 'Chevrolet',
    modelo: 'Onix',
    ano: 2021,
    placa: 'RTB4C56',
    arquivado_em: null,
    criado_em: CRIACAO,
    atualizado_em: CRIACAO,
  },
  {
    id: ID_HILUX,
    casa_id: ID_CASA,
    apelido: 'Hilux',
    tipo: 'carro',
    cor: 'ardosia',
    combustiveis_aceitos: ['diesel'],
    combustivel_padrao: 'diesel',
    marca: 'Toyota',
    modelo: 'Hilux',
    ano: 2017,
    placa: 'RTC7D89',
    arquivado_em: null,
    criado_em: CRIACAO,
    atualizado_em: CRIACAO,
  },
  {
    id: ID_MOTO,
    casa_id: ID_CASA,
    apelido: 'Biz da Ana',
    tipo: 'moto',
    cor: 'ambar',
    combustiveis_aceitos: ['gasolina'],
    combustivel_padrao: 'gasolina',
    marca: 'Honda',
    modelo: 'Biz 125',
    ano: 2022,
    placa: 'RTD1E23',
    arquivado_em: null,
    criado_em: CRIACAO,
    atualizado_em: CRIACAO,
  },
]

export const POSTOS: Posto[] = [
  {
    id: ID_POSTO_SHELL,
    casa_id: ID_CASA,
    apelido: 'Shell da Av. Brasil',
    bandeira: 'shell',
    favorito: true,
    arquivado_em: null,
    criado_em: CRIACAO,
    atualizado_em: CRIACAO,
  },
  {
    id: ID_POSTO_IPIRANGA,
    casa_id: ID_CASA,
    apelido: 'Ipiranga do Centro',
    bandeira: 'ipiranga',
    favorito: true,
    arquivado_em: null,
    criado_em: CRIACAO,
    atualizado_em: CRIACAO,
  },
  {
    id: ID_POSTO_DO_ZE,
    casa_id: ID_CASA,
    apelido: 'Posto do Zé',
    bandeira: 'branca',
    favorito: false,
    arquivado_em: null,
    criado_em: '2026-07-04T22:10:00.000Z',
    atualizado_em: '2026-07-04T22:10:00.000Z',
  },
]

/** Reduz o ruído: os campos que quase toda linha repete. */
function abastecimento(
  numero: number,
  linha: Omit<
    Abastecimento,
    'id' | 'casa_id' | 'criado_em' | 'atualizado_em' | 'deletado_em'
  > &
    Partial<Pick<Abastecimento, 'criado_em' | 'deletado_em'>>,
): Abastecimento {
  const criado_em = linha.criado_em ?? `${linha.data}T21:40:00.000Z`
  return {
    ...linha,
    id: `40000000-0000-4000-8000-${String(numero).padStart(12, '0')}`,
    casa_id: ID_CASA,
    criado_em,
    atualizado_em: criado_em,
    deletado_em: linha.deletado_em ?? null,
  }
}

/**
 * Inclui o registro deletado, porque é o espelho fiel do que o servidor
 * devolveria no pull. Para cálculo, use `ABASTECIMENTOS_ATIVOS`: registro
 * excluído desaparece de toda a interface e de todos os totais (5.7).
 */
export const ABASTECIMENTOS: Abastecimento[] = [
  // Civic (flex) ---------------------------------------------------------
  abastecimento(1, {
    veiculo_id: ID_CIVIC,
    data: '2026-06-05',
    valor_total: 24618,
    litros: 41732,
    preco_litro: 5899,
    odometro: 84120,
    tanque_cheio: true,
    posto_id: ID_POSTO_SHELL,
    combustivel: 'gasolina',
    registrado_por_id: ID_PAI,
    pagante_id: ID_PAI,
    observacao: null,
  }),
  abastecimento(2, {
    veiculo_id: ID_CIVIC,
    data: '2026-06-20',
    valor_total: 17992,
    litros: 30500,
    preco_litro: 5899,
    odometro: 84480,
    tanque_cheio: true,
    posto_id: ID_POSTO_SHELL,
    combustivel: 'gasolina',
    registrado_por_id: ID_PAI,
    pagante_id: ID_PAI,
    observacao: null,
  }),
  // Parcial no meio do intervalo: entra no custo e torna o consumo do
  // intervalo aproximado (5.3).
  abastecimento(3, {
    veiculo_id: ID_CIVIC,
    data: '2026-07-04',
    valor_total: 11898,
    litros: 20000,
    preco_litro: 5949,
    odometro: 84690,
    tanque_cheio: false,
    posto_id: ID_POSTO_DO_ZE,
    combustivel: 'gasolina',
    registrado_por_id: ID_LEONARDO,
    pagante_id: ID_LEONARDO,
    observacao: 'Só R$ 100 para chegar em casa',
  }),
  abastecimento(4, {
    veiculo_id: ID_CIVIC,
    data: '2026-07-18',
    valor_total: 13147,
    litros: 22100,
    preco_litro: 5949,
    odometro: 84980,
    tanque_cheio: true,
    posto_id: ID_POSTO_IPIRANGA,
    combustivel: 'gasolina',
    registrado_por_id: ID_PAI,
    pagante_id: ID_PAI,
    observacao: null,
  }),
  // Sem odômetro e de etanol: exercita o campo opcional em branco e o
  // seletor de combustível do veículo flex (5.2).
  abastecimento(5, {
    veiculo_id: ID_CIVIC,
    data: '2026-08-02',
    valor_total: 6299,
    litros: 15000,
    preco_litro: 4199,
    odometro: null,
    tanque_cheio: false,
    posto_id: ID_POSTO_IPIRANGA,
    combustivel: 'etanol',
    registrado_por_id: ID_LEONARDO,
    pagante_id: ID_LEONARDO,
    observacao: null,
  }),
  abastecimento(6, {
    veiculo_id: ID_CIVIC,
    data: '2026-08-16',
    valor_total: 17967,
    litros: 30000,
    preco_litro: 5989,
    odometro: 85510,
    tanque_cheio: true,
    posto_id: ID_POSTO_SHELL,
    combustivel: 'gasolina',
    registrado_por_id: ID_PAI,
    pagante_id: ID_PAI,
    observacao: null,
  }),

  // Onix (gasolina) ------------------------------------------------------
  abastecimento(7, {
    veiculo_id: ID_ONIX,
    data: '2026-06-08',
    valor_total: 22416,
    litros: 38000,
    preco_litro: 5899,
    odometro: 42010,
    tanque_cheio: true,
    posto_id: ID_POSTO_SHELL,
    combustivel: 'gasolina',
    registrado_por_id: ID_MAE,
    pagante_id: ID_MAE,
    observacao: null,
  }),
  abastecimento(8, {
    veiculo_id: ID_ONIX,
    data: '2026-07-06',
    valor_total: 21416,
    litros: 36000,
    preco_litro: 5949,
    odometro: 42480,
    tanque_cheio: true,
    posto_id: ID_POSTO_SHELL,
    combustivel: 'gasolina',
    registrado_por_id: ID_MAE,
    pagante_id: ID_MAE,
    observacao: null,
  }),
  // Excluído (5.7). Está aqui porque o pull o traria, e porque o teste de
  // sync da fase 2 precisa de um soft delete para exercitar.
  abastecimento(9, {
    veiculo_id: ID_ONIX,
    data: '2026-07-25',
    valor_total: 11898,
    litros: 20000,
    preco_litro: 5949,
    odometro: null,
    tanque_cheio: false,
    posto_id: null,
    combustivel: 'gasolina',
    registrado_por_id: ID_MAE,
    pagante_id: ID_MAE,
    observacao: 'Lançado no veículo errado',
    deletado_em: '2026-07-25T23:10:00.000Z',
  }),
  // Só valor, o caso 4 da 5.1: entra no total de gasto e em nada mais. É o
  // que invalida o intervalo 42480 → 42950, porque sem litros a soma do
  // intervalo sairia menor que o volume real.
  abastecimento(10, {
    veiculo_id: ID_ONIX,
    data: '2026-08-01',
    valor_total: 10000,
    litros: null,
    preco_litro: null,
    odometro: null,
    tanque_cheio: false,
    posto_id: null,
    combustivel: 'gasolina',
    registrado_por_id: ID_MAE,
    pagante_id: ID_MAE,
    observacao: null,
  }),
  abastecimento(11, {
    veiculo_id: ID_ONIX,
    data: '2026-08-14',
    valor_total: 20662,
    litros: 34500,
    preco_litro: 5989,
    odometro: 42950,
    tanque_cheio: true,
    posto_id: ID_POSTO_IPIRANGA,
    combustivel: 'gasolina',
    registrado_por_id: ID_MAE,
    pagante_id: ID_MAE,
    observacao: null,
  }),

  // Hilux (diesel) -------------------------------------------------------
  abastecimento(12, {
    veiculo_id: ID_HILUX,
    data: '2026-06-12',
    valor_total: 44093,
    litros: 70000,
    preco_litro: 6299,
    odometro: 128400,
    tanque_cheio: true,
    posto_id: ID_POSTO_IPIRANGA,
    combustivel: 'diesel',
    registrado_por_id: ID_LEONARDO,
    pagante_id: ID_LEONARDO,
    observacao: null,
  }),
  abastecimento(13, {
    veiculo_id: ID_HILUX,
    data: '2026-07-10',
    valor_total: 46030,
    litros: 72500,
    preco_litro: 6349,
    odometro: 129050,
    tanque_cheio: true,
    posto_id: ID_POSTO_IPIRANGA,
    combustivel: 'diesel',
    registrado_por_id: ID_LEONARDO,
    pagante_id: ID_PAI,
    observacao: 'Viagem para o sítio',
  }),
  abastecimento(14, {
    veiculo_id: ID_HILUX,
    data: '2026-08-09',
    valor_total: 45433,
    litros: 71000,
    preco_litro: 6399,
    odometro: 129700,
    tanque_cheio: true,
    posto_id: ID_POSTO_IPIRANGA,
    combustivel: 'diesel',
    registrado_por_id: ID_LEONARDO,
    pagante_id: ID_LEONARDO,
    observacao: null,
  }),

  // Moto (gasolina) ------------------------------------------------------
  // Um único tanque cheio: consumo é null e o bloco não aparece (12.6).
  abastecimento(15, {
    veiculo_id: ID_MOTO,
    data: '2026-06-15',
    valor_total: 7079,
    litros: 12000,
    preco_litro: 5899,
    odometro: 12400,
    tanque_cheio: true,
    posto_id: ID_POSTO_DO_ZE,
    combustivel: 'gasolina',
    registrado_por_id: ID_ANA,
    pagante_id: ID_ANA,
    observacao: null,
  }),
  abastecimento(16, {
    veiculo_id: ID_MOTO,
    data: '2026-07-20',
    valor_total: 4759,
    litros: 8000,
    preco_litro: 5949,
    odometro: 12900,
    tanque_cheio: false,
    posto_id: ID_POSTO_DO_ZE,
    combustivel: 'gasolina',
    registrado_por_id: ID_ANA,
    pagante_id: ID_ANA,
    observacao: null,
  }),
  abastecimento(17, {
    veiculo_id: ID_MOTO,
    data: '2026-08-10',
    valor_total: 3000,
    litros: null,
    preco_litro: null,
    odometro: null,
    tanque_cheio: false,
    posto_id: null,
    combustivel: 'gasolina',
    registrado_por_id: ID_ANA,
    pagante_id: ID_ANA,
    observacao: null,
  }),
]

/** O que a interface e os cálculos veem: tudo menos o excluído (5.7). */
export const ABASTECIMENTOS_ATIVOS: Abastecimento[] = ABASTECIMENTOS.filter(
  (linha) => linha.deletado_em === null,
)

/**
 * Os registros ativos de um veículo, que é o recorte que todo cálculo da 5.3,
 * 5.4 e 5.5 exige (ver as pré-condições em `registros.ts`).
 */
export function abastecimentosDoVeiculo(veiculoId: string): Abastecimento[] {
  return ABASTECIMENTOS_ATIVOS.filter((linha) => linha.veiculo_id === veiculoId)
}

/** Conjunto completo, na forma que a fase 2 vai usar para popular o Dexie. */
export const FROTA = {
  casa: CASA,
  usuarios: USUARIOS,
  veiculos: VEICULOS,
  postos: POSTOS,
  abastecimentos: ABASTECIMENTOS,
} as const
