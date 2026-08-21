import type { DataIso } from '@/dominio/esquemas/comum'
import {
  CASAS_DECIMAIS,
  dividirArredondando,
  garantirInteiroSeguro,
  partesDecimais,
  type Centavos,
  type MilesimosDeKmPorLitro,
  type Mililitros,
  type MilirreaisPorKm,
  type MilirreaisPorLitro,
  type Quilometros,
} from '@/dominio/unidades'

/**
 * Formatação da seção 8.5. Junto com o mapper do sync (13.6), é o único lugar
 * do projeto onde a unidade inteira vira decimal.
 *
 * ### Por que não `Intl.NumberFormat`
 *
 * Porque a 8.5 especifica a saída caractere por caractere, e o `Intl` decide
 * detalhes por conta própria: em `pt-BR` ele separa `R$` do número com espaço
 * **não separável** (U+00A0), não com o espaço comum que a especificação
 * escreve, e o resultado pode mudar entre versões de ICU. Montar a string a
 * partir do inteiro é determinístico, testável com igualdade exata, e mantém a
 * promessa de nunca passar por float: o número nunca deixa de ser inteiro
 * antes de virar texto.
 *
 * ### Onde acontece o arredondamento
 *
 * Só quando a exibição pede **menos** casas do que a unidade carrega, e sempre
 * pela mesma `dividirArredondando`:
 *
 * | Formatador | Unidade | Casas exibidas | Arredonda? |
 * |---|---|---|---|
 * | `formatarMoeda` | centavos (2) | 2 | não |
 * | `formatarLitros` | mililitros (3) | 2 | sim, mililitro → centilitro |
 * | `formatarPrecoLitro` | milirreais/L (3) | 3 | não |
 * | `formatarOdometro` | km (0) | 0 | não |
 * | `formatarConsumo` | milésimos km/L (3) | 1 | sim, milésimo → décimo |
 * | `formatarCustoPorKm` | milirreais/km (3) | 2 | sim, milirreal → centavo |
 * | `formatarVariacaoMensal` | centavos (2) | 0 | sim, na divisão do percentual |
 *
 * Este é o **segundo e último** arredondamento na vida de um número deste
 * domínio. O primeiro aconteceu na derivação ou no cálculo da métrica. Nenhum
 * cálculo consome a saída de um formatador, então não existe acúmulo.
 */

const SEPARADOR_DE_MILHAR = '.'
const SEPARADOR_DECIMAL = ','

/**
 * Escreve um inteiro na menor unidade como decimal pt-BR.
 *
 * `casasDaUnidade` é quantas casas o inteiro representa (centavo carrega 2),
 * `casasExibidas` é quantas a 8.5 pede. Quando a segunda é menor, a diferença
 * é arredondada; quando é maior, o número é escalado sem inventar precisão.
 */
/**
 * Escreve um inteiro da menor unidade como decimal pt-BR, sem símbolo nem
 * sufixo.
 *
 * É a primitiva dos formatadores abaixo e também das máscaras de campo
 * numérico do formulário (6.5), que precisam mostrar o valor digitado com a
 * vírgula no lugar certo sem que o número deixe de ser inteiro por um instante.
 * Exportada por isso: a alternativa seria a interface reimplementar a mesma
 * regra de vírgula e milhar, e as duas divergirem.
 */
export function formatarDecimalPtBr(
  valor: number,
  casasDaUnidade: number,
  casasExibidas: number,
): string {
  return escreverDecimal(valor, casasDaUnidade, casasExibidas)
}

function escreverDecimal(
  valor: number,
  casasDaUnidade: number,
  casasExibidas: number,
): string {
  const { negativo, inteira, fracao } = partesDecimais(
    valor,
    casasDaUnidade,
    casasExibidas,
  )

  const comMilhar = agruparMilhar(inteira)
  const semSinal =
    casasExibidas > 0 ? `${comMilhar}${SEPARADOR_DECIMAL}${fracao}` : comMilhar

  return negativo ? `-${semSinal}` : semSinal
}

/** Ponto a cada três dígitos, da direita para a esquerda. */
function agruparMilhar(digitos: string): string {
  return digitos.replace(/\B(?=(\d{3})+(?!\d))/g, SEPARADOR_DE_MILHAR)
}

/**
 * `R$ 1.234,56`. Sempre com separador de milhar e duas casas (8.5).
 *
 * O sinal, quando existe, vem antes do símbolo: `-R$ 1.234,56`. Abastecimento
 * nunca é negativo, mas variação entre meses (6.4) é.
 */
export function formatarMoeda(valor: Centavos): string {
  const numero = escreverDecimal(valor, CASAS_DECIMAIS.centavos, 2)
  return numero.startsWith('-') ? `-R$ ${numero.slice(1)}` : `R$ ${numero}`
}

/** `41,73 L`. Duas casas (8.5). */
export function formatarLitros(valor: Mililitros): string {
  return `${escreverDecimal(valor, CASAS_DECIMAIS.mililitros, 2)} L`
}

/** `R$ 5,899/L`. Três casas, que é o motivo de a unidade ser milirreal (4.5). */
export function formatarPrecoLitro(valor: MilirreaisPorLitro): string {
  return `R$ ${escreverDecimal(valor, CASAS_DECIMAIS.milirreaisPorLitro, 3)}/L`
}

/** `84.120 km`. Separador de milhar, sem casa decimal (8.5). */
export function formatarOdometro(valor: Quilometros): string {
  return `${escreverDecimal(valor, CASAS_DECIMAIS.quilometros, 0)} km`
}

/**
 * `11,8 km/L`. Uma casa (8.5).
 *
 * Recebe o número, não o `ConsumoMedio` inteiro: o aviso de aproximação da 5.3
 * é decisão de layout — asterisco, texto ao lado, ícone — e não cabe numa
 * função que produz string. Quem chama já foi obrigado pelo tipo a olhar o
 * flag para chegar até aqui.
 */
export function formatarConsumo(valor: MilesimosDeKmPorLitro): string {
  return `${escreverDecimal(valor, CASAS_DECIMAIS.milesimosDeKmPorLitro, 1)} km/L`
}

/**
 * `R$ 0,84/km`. Duas casas (8.5).
 *
 * Duas, e não as três de `preco_litro`, porque a natureza do número é outra: o
 * preço por litro é lido na bomba e conferido no cupom, o custo por km é uma
 * média que muda a cada registro novo, e a terceira casa dele seria precisão
 * falsa. A unidade interna segue em milirreais por km (5.4) para que este seja
 * o único arredondamento.
 */
export function formatarCustoPorKm(valor: MilirreaisPorKm): string {
  const numero = escreverDecimal(valor, CASAS_DECIMAIS.milirreaisPorKm, 2)
  return numero.startsWith('-')
    ? `-R$ ${numero.slice(1)}/km`
    : `R$ ${numero}/km`
}

/**
 * A variação contra o mês anterior do cabeçalho do dashboard (6.4), no formato
 * da 8.5: `+12%`, `-8%`, `0%` ou ausência.
 *
 * Recebe os dois totais em vez de um percentual já calculado porque a decisão
 * de haver ou não variação depende do par, e não do resultado: é o mês anterior
 * vazio que decide. Deixar o cálculo do lado de fora seria deixar essa decisão
 * para cada tela que exibir o número, e a 6.4 é explícita em que quem decide se
 * a métrica aparece é o domínio.
 *
 * Casos, na ordem em que são resolvidos:
 *
 * - mês anterior sem gasto e mês atual com gasto → `null`. Variação contra zero
 *   não é número, então não há o que exibir: nem percentual, nem palavra. É a
 *   mesma forma de `formatarProporcao` com total zero, pelo mesmo motivo
 * - os dois sem gasto → `0%`. Não houve variação, e chamar de novidade um mês
 *   vazio seria mentir. Na prática a 6.4 nem chega aqui, porque o estado vazio
 *   substitui o bloco inteiro
 * - variação que arredonda para zero → `0%`, sem sinal, inclusive quando o
 *   valor exato era negativo. `-0%` parece defeito de software
 * - o resto → percentual inteiro com sinal explícito
 *
 * **O primeiro caso devolvia a palavra `novo` até a 1.8, e o token estava certo
 * isolado.** O que não funcionou foi a composição: a 6.4 substitui esta saída
 * num molde escrito para percentual, e o resultado lido em uso foi "novo contra
 * o mês anterior" — substantivo onde a frase esperava número. `null` resolve na
 * origem, porque obriga a tela a omitir a cláusula inteira em vez de montar uma
 * frase em volta de um valor que não é percentual.
 *
 * O arredondamento é o do domínio, meio para longe do zero, aplicado sobre o
 * percentual inteiro. Nada de casa decimal: a 6.4 pede texto pequeno ao lado
 * do total, não análise.
 */
export function formatarVariacaoMensal(
  atual: Centavos,
  anterior: Centavos,
): string | null {
  garantirInteiroSeguro(atual, 'total do mês atual')
  garantirInteiroSeguro(anterior, 'total do mês anterior')

  if (anterior === 0) return atual === 0 ? '0%' : null

  const percentual = dividirArredondando((atual - anterior) * 100, anterior)
  if (percentual === 0) return '0%'
  return percentual > 0 ? `+${percentual}%` : `${percentual}%`
}

const MESES = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
] as const

/** Abreviação de três letras, minúscula e sem ponto, como a 8.5 escreve. */
const MESES_CURTOS = [
  'jan',
  'fev',
  'mar',
  'abr',
  'mai',
  'jun',
  'jul',
  'ago',
  'set',
  'out',
  'nov',
  'dez',
] as const

/**
 * Quebra `AAAA-MM-DD` em números, sem passar por `Date`.
 *
 * Passar por `Date` reintroduziria fuso onde não existe: `new Date('2026-08-12')`
 * é meia-noite UTC, que em São Paulo ainda é dia 11. A 5.6 fixa o fuso da casa
 * e a data já chegou aqui como dia de calendário.
 */
function partesDaData(data: DataIso): { dia: number; mes: number; ano: number } {
  const [ano, mes, dia] = data.split('-')
  return { dia: Number(dia), mes: Number(mes), ano: Number(ano) }
}

/** `12 ago`. Data em listas (8.5). */
export function formatarDataCurta(data: DataIso): string {
  const { dia, mes } = partesDaData(data)
  return `${dia} ${MESES_CURTOS[mes - 1]}`
}

/** `12 de agosto de 2026`. Data em detalhe (8.5). */
export function formatarDataLonga(data: DataIso): string {
  const { dia, mes, ano } = partesDaData(data)
  return `${dia} de ${MESES[mes - 1]} de ${ano}`
}

/**
 * `agosto de 2026`. O rótulo do seletor de mês do dashboard (6.4) e o
 * cabeçalho de grupo do histórico (6.7).
 *
 * Recebe `AAAA-MM`, e segue a forma da data em detalhe da 8.5 em vez de
 * inventar uma terceira: o app já escreve `12 de agosto de 2026`, então o mês
 * sozinho é o mesmo texto sem o dia.
 */
export function formatarMes(mes: string): string {
  const [ano, numero] = [mes.slice(0, 4), Number(mes.slice(5, 7))]
  return `${MESES[numero - 1]} de ${ano}`
}

/** `agosto/2026`. A forma abreviada, que a 9.1 usa no resumo do WhatsApp. */
export function formatarMesCurto(mes: string): string {
  return `${MESES[Number(mes.slice(5, 7)) - 1]}/${mes.slice(0, 4)}`
}

/**
 * `42%`. O percentual que a parte representa do total, sem casa decimal e sem
 * sinal, como no exemplo da 9.1: `Civic do pai: R$ 520,00 (42%)`.
 *
 * Diferente de `formatarVariacaoMensal`, que é variação entre dois meses e por
 * isso leva sinal. Aqui a parte nunca é maior que o todo nem negativa, então
 * sinal só poluiria.
 *
 * Total zero devolve `null`: nada representa fração de nada, e o bloco que
 * mostraria isso não tem o que mostrar.
 */
export function formatarProporcao(
  parte: Centavos,
  total: Centavos,
): string | null {
  garantirInteiroSeguro(parte, 'parte')
  garantirInteiroSeguro(total, 'total')
  if (total === 0) return null

  return `${dividirArredondando(parte * 100, total)}%`
}
