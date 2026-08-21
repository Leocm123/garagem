import { z } from 'zod'

import { anoEmSaoPaulo } from '@/dominio/data'
import {
  esquemaTimestamp,
  esquemaUuid,
  textoObrigatorio,
  textoOpcional,
  textoOpcionalDeEntrada,
} from '@/dominio/esquemas/comum'
import {
  esquemaCombustivel,
  esquemaCorVeiculo,
  esquemaTipoVeiculo,
  type Combustivel,
  type CorVeiculo,
} from '@/dominio/esquemas/enums'

/** Piso de `veiculo.ano` (4.3). O mesmo do `check` do banco. */
export const ANO_MINIMO_DE_VEICULO = 1950

/**
 * Teto de `veiculo.ano` no **banco** (13.5). Grosseiro de propósito: o limite
 * real depende de `now()`, que não cabe num `check`, e ano de veículo é
 * metadado decorativo sem efeito em nenhum cálculo de dinheiro.
 */
export const ANO_MAXIMO_NO_BANCO = 2100

/**
 * Teto real de `veiculo.ano` (4.3): ano corrente em São Paulo mais um, porque
 * a montadora lança o modelo do ano seguinte antes da virada.
 *
 * **Esta é a única regra da especificação cuja fronteira exata não está no
 * banco** (13.5). Ela existe aqui e em nenhum outro lugar. Avaliada a cada
 * `parse`, não na carga do módulo, para que uma aba aberta na virada do ano
 * não recuse o modelo novo.
 */
export function anoMaximoDeVeiculo(agora?: Date): number {
  return anoEmSaoPaulo(agora) + 1
}

/**
 * Mínimo um combustível e sem repetição (4.3). Mesma regra da função
 * `combustiveis_validos` do banco.
 */
const esquemaCombustiveisAceitos = z
  .array(esquemaCombustivel)
  .min(1, { error: 'Escolha pelo menos um combustível' })
  .refine((lista) => new Set(lista).size === lista.length, {
    error: 'Combustível repetido na lista',
  })

/**
 * `combustivel_padrao` tem que estar entre os aceitos (4.3, 5.2). O erro é
 * apontado no campo do padrão, que é o que o formulário consegue corrigir.
 */
function verificarPadraoAceito<
  T extends { combustiveis_aceitos: Combustivel[]; combustivel_padrao: Combustivel },
>(valor: T, ctx: z.RefinementCtx): void {
  if (!valor.combustiveis_aceitos.includes(valor.combustivel_padrao)) {
    ctx.addIssue({
      code: 'custom',
      path: ['combustivel_padrao'],
      message: 'O combustível padrão precisa estar entre os aceitos',
    })
  }
}

/**
 * Seção 4.3, espelho da linha do banco.
 *
 * `meta_mensal` é omitido de propósito. A 4.3 marca o campo como reservado
 * para a v2 e a seção 10 proíbe orçamento mensal na v1; deixar a coluna fora
 * do schema é o que garante que ninguém a leia por engano, já que o Zod
 * descarta chave desconhecida no pull.
 *
 * `cor` não tem unicidade nem aqui nem no banco (4.3): a regra "cor única
 * entre os ativos" tem exceção quando as oito estão em uso, então vive como
 * aviso na tela de cadastro, não como validação de schema.
 */
export const esquemaVeiculo = z
  .object({
    id: esquemaUuid,
    casa_id: esquemaUuid,
    apelido: textoObrigatorio(30),
    tipo: esquemaTipoVeiculo,
    cor: esquemaCorVeiculo,
    combustiveis_aceitos: esquemaCombustiveisAceitos,
    combustivel_padrao: esquemaCombustivel,
    marca: textoOpcional(40),
    modelo: textoOpcional(40),
    ano: z
      .int()
      .min(ANO_MINIMO_DE_VEICULO)
      .max(ANO_MAXIMO_NO_BANCO)
      .nullable(),
    placa: textoOpcional(8),
    arquivado_em: esquemaTimestamp.nullable(),
    criado_em: esquemaTimestamp,
    atualizado_em: esquemaTimestamp,
  })
  .superRefine(verificarPadraoAceito)
export type Veiculo = z.infer<typeof esquemaVeiculo>

/**
 * Entrada do formulário de veículo (6.3, 6.6). Igual à entidade, sem as
 * colunas que o app não digita, e com o teto exato de `ano`.
 */
export const esquemaEntradaDeVeiculo = z
  .object({
    apelido: z.string().trim().min(1).max(30),
    tipo: esquemaTipoVeiculo,
    cor: esquemaCorVeiculo,
    combustiveis_aceitos: esquemaCombustiveisAceitos,
    combustivel_padrao: esquemaCombustivel,
    marca: textoOpcionalDeEntrada(40),
    modelo: textoOpcionalDeEntrada(40),
    ano: z
      .int()
      .min(ANO_MINIMO_DE_VEICULO, {
        error: `Ano não pode ser antes de ${ANO_MINIMO_DE_VEICULO}`,
      })
      .refine((ano) => ano <= anoMaximoDeVeiculo(), {
        error: 'Ano não pode ser depois do próximo',
      })
      .nullable(),
    placa: textoOpcionalDeEntrada(8),
  })
  .superRefine(verificarPadraoAceito)
export type EntradaDeVeiculo = z.infer<typeof esquemaEntradaDeVeiculo>

/** Veículo arquivado sai do seletor e da lista principal (4.3, 5.8). */
export function veiculoEstaAtivo(veiculo: Veiculo): boolean {
  return veiculo.arquivado_em === null
}

/** Quantas cores a paleta fechada da 8.2 tem. */
export const TOTAL_DE_CORES = esquemaCorVeiculo.options.length

/**
 * O veículo ativo que já usa esta cor, ou `null` quando ela está livre.
 *
 * A regra da 4.3 é que a cor seja única entre os ativos, e ela **tem exceção**:
 * quando as oito cores estão em uso, repetir é permitido. Por isso não existe
 * constraint no banco — ela bloquearia o nono veículo — e por isso a resposta
 * aqui é um aviso, não um erro.
 *
 * Devolve o veículo, e não um booleano, porque o aviso da tela precisa dizer com
 * quem a cor está: "Essa cor já é do Civic do pai" resolve, "cor repetida" não.
 */
export function veiculoComAMesmaCor(
  cor: CorVeiculo,
  veiculos: readonly Veiculo[],
  ignorarId?: string,
): Veiculo | null {
  const ativos = veiculos.filter(
    (veiculo) => veiculoEstaAtivo(veiculo) && veiculo.id !== ignorarId,
  )

  // Paleta esgotada: a regra deixa de valer e o aviso só atrapalharia.
  if (new Set(ativos.map((veiculo) => veiculo.cor)).size >= TOTAL_DE_CORES) {
    return null
  }

  return ativos.find((veiculo) => veiculo.cor === cor) ?? null
}

/** As cores que nenhum veículo ativo está usando, na ordem da paleta (8.2). */
export function coresLivres(
  veiculos: readonly Veiculo[],
  ignorarId?: string,
): CorVeiculo[] {
  const usadas = new Set(
    veiculos
      .filter((veiculo) => veiculoEstaAtivo(veiculo) && veiculo.id !== ignorarId)
      .map((veiculo) => veiculo.cor),
  )
  return esquemaCorVeiculo.options.filter((cor) => !usadas.has(cor))
}

/**
 * O formulário mostra o seletor de combustível só para veículo com dois ou
 * mais aceitos (5.2). Com um só, o campo não aparece e o valor gravado é o
 * padrão.
 */
export function precisaEscolherCombustivel(veiculo: Veiculo): boolean {
  return veiculo.combustiveis_aceitos.length > 1
}
