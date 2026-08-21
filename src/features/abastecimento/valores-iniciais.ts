import {
  hojeEmSaoPaulo,
  type Abastecimento,
  type EntradaDeAbastecimento,
  type Veiculo,
} from '@/dominio'

/**
 * O pré-preenchimento da 6.5, como função pura.
 *
 * Fica separado do componente porque é a regra que faz ou desfaz o requisito
 * central da seção: abrir, digitar o valor, salvar. Se o veículo vier errado, o
 * caso comum passa a ter dois toques a mais, e isso é testável sem DOM.
 *
 * A 6.5 manda abrir com data de hoje, o último veículo abastecido **por este
 * usuário**, o próprio usuário como pagante e tanque cheio desligado.
 */
export type ContextoDeAbertura = {
  usuarioId: string
  /** Último veículo abastecido por este usuário, ou `null` se ele nunca registrou. */
  ultimoVeiculoId: string | null
  veiculosAtivos: readonly Veiculo[]
  hoje?: string
}

export function valoresIniciais(
  contexto: ContextoDeAbertura,
): EntradaDeAbastecimento | null {
  const veiculo = veiculoDeAbertura(contexto)
  if (veiculo === null) return null

  return {
    veiculo_id: veiculo.id,
    data: contexto.hoje ?? hojeEmSaoPaulo(),
    // Zero não é valor válido (4.5) e o campo abre vazio, com foco. `valor_total`
    // é obrigatório no tipo, então o formulário guarda o valor à parte e só monta
    // a entrada quando há dígito. Aqui vai o mínimo aceito pelo schema.
    valor_total: 1,
    litros: null,
    preco_litro: null,
    odometro: null,
    tanque_cheio: false,
    posto_id: null,
    combustivel: combustivelDeAbertura(veiculo),
    pagante_id: contexto.usuarioId,
    observacao: null,
  }
}

/**
 * O último veículo abastecido por este usuário, ou o primeiro da lista quando
 * ele nunca registrou nada — o que acontece no primeiro uso e depois de entrar
 * numa casa por convite.
 *
 * Veículo que foi arquivado desde o último abastecimento não serve de padrão:
 * ele nem aparece no seletor (4.3), e abrir o formulário com uma escolha
 * invisível deixaria o botão de salvar recusando sem explicação.
 */
function veiculoDeAbertura(contexto: ContextoDeAbertura): Veiculo | null {
  const ativos = contexto.veiculosAtivos
  if (ativos.length === 0) return null

  const ultimo = ativos.find((veiculo) => veiculo.id === contexto.ultimoVeiculoId)
  return ultimo ?? ativos[0]
}

/**
 * O combustível já vem escolhido (5.2): veículo de combustível único nem mostra
 * o campo, e veículo flex abre com o padrão pré-selecionado, alterável em um
 * toque.
 */
function combustivelDeAbertura(veiculo: Veiculo) {
  return veiculo.combustivel_padrao
}

/**
 * Os campos editáveis de um registro existente (5.7), na forma que o formulário
 * usa. `id`, `casa_id`, `registrado_por_id` e `criado_em` ficam de fora porque
 * são imutáveis e a camada de escrita os lê da linha local, não da entrada.
 */
export function entradaDoRegistro(linha: Abastecimento): EntradaDeAbastecimento {
  return {
    veiculo_id: linha.veiculo_id,
    data: linha.data,
    valor_total: linha.valor_total,
    litros: linha.litros,
    preco_litro: linha.preco_litro,
    odometro: linha.odometro,
    tanque_cheio: linha.tanque_cheio,
    posto_id: linha.posto_id,
    combustivel: linha.combustivel,
    pagante_id: linha.pagante_id,
    observacao: linha.observacao,
  }
}
