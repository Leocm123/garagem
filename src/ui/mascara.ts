import { formatarDecimalPtBr } from '@/dominio'

/**
 * Máscara de campo numérico, no estilo calculadora: os dígitos entram pela
 * direita e a vírgula fica fixa.
 *
 * É o que sustenta o requisito central da 6.5, de que o caso comum seja abrir,
 * digitar o valor e salvar. Digitar `5000` num campo de duas casas dá
 * `R$ 50,00` sem tocar em vírgula, ponto ou seta.
 *
 * O valor **nunca deixa de ser inteiro na menor unidade** (4.5): o que muda é a
 * cadeia de dígitos, e a vírgula é só onde o formatador a escreve. Não existe
 * `parseFloat` em nenhum ponto deste caminho, que é a diferença entre um campo
 * de dinheiro correto e um que arredonda errado em algum centavo.
 */

/**
 * Lê o inteiro que a cadeia de dígitos representa, ignorando qualquer coisa que
 * não seja dígito — inclusive a vírgula e os pontos que o próprio formatador
 * escreveu, que é o que permite reaproveitar o texto exibido como estado.
 *
 * Campo vazio devolve `null`, não zero: campo opcional em branco precisa virar
 * coluna nula (4.5), e `0` seria um valor digitado.
 */
export function lerDigitos(texto: string): number | null {
  const digitos = texto.replace(/\D/g, '')
  if (digitos === '') return null

  // `replace(/^0+/)` em vez de só `Number`: cadeia longa de zeros à esquerda
  // passaria do inteiro seguro sem necessidade.
  const semZerosAEsquerda = digitos.replace(/^0+(?=\d)/, '')
  if (semZerosAEsquerda.length > 15) return null

  return Number(semZerosAEsquerda)
}

/**
 * O texto a exibir no campo. `null` vira campo vazio, e não `0,00`: placeholder
 * é mais honesto que um zero que ninguém digitou.
 */
export function escreverMascara(
  valor: number | null,
  casas: number,
): string {
  if (valor === null) return ''
  return formatarDecimalPtBr(valor, casas, casas)
}

/**
 * Aplica o que foi digitado, ou mantém o valor anterior quando o resultado
 * passaria do teto do campo.
 *
 * Ignorar a tecla é melhor que cortar o número no meio: cortar transforma
 * `R$ 1.000,00` digitado em `R$ 100,00` gravado, um erro de dez vezes que a
 * pessoa só descobre depois.
 */
export function aplicarMascara(
  textoDigitado: string,
  anterior: number | null,
  maximo: number,
): number | null {
  const lido = lerDigitos(textoDigitado)
  if (lido === null) return null
  if (lido > maximo) return anterior
  return lido
}
