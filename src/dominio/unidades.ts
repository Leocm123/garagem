/**
 * Unidades inteiras do domínio (4.5, 13.8) e a **única** regra de
 * arredondamento do projeto.
 *
 * Todo número deste domínio é inteiro na menor unidade. Float é proibido:
 * `0.1 + 0.2` não fecha o total do mês e erro de arredondamento em dinheiro
 * não tem como ser explicado para quem usa. Os apelidos de tipo abaixo não
 * são marcas nominais, então não impedem passar centavo onde se espera
 * mililitro; servem para que a assinatura da função diga a unidade sem
 * depender de comentário.
 *
 * A conversão de inteiro para decimal acontece em exatamente dois lugares
 * (4.5): o mapper do sync (13.6) e os formatadores de exibição (8.5, em
 * `formato.ts`). Nenhuma função de cálculo converte nada.
 */

/** Dinheiro. `R$ 123,45` → `12345`. */
export type Centavos = number

/** Volume. `41,732 L` → `41732`. */
export type Mililitros = number

/** Preço por litro em milésimos de real. `R$ 5,899/L` → `5899`. */
export type MilirreaisPorLitro = number

/** Odômetro e distância. `84120 km` → `84120`. */
export type Quilometros = number

/** Consumo em milésimos de km/L. `11,803 km/L` → `11803`. Ver 5.3. */
export type MilesimosDeKmPorLitro = number

/** Custo por km em milésimos de real. `R$ 0,661/km` → `661`. Ver 5.4. */
export type MilirreaisPorKm = number

/**
 * Casas decimais que cada unidade inteira carrega. É o que os formatadores
 * da 8.5 usam para saber onde fica a vírgula, e o que a derivação da 5.1 usa
 * para montar seus fatores.
 */
export const CASAS_DECIMAIS = {
  centavos: 2,
  mililitros: 3,
  milirreaisPorLitro: 3,
  quilometros: 0,
  milesimosDeKmPorLitro: 3,
  milirreaisPorKm: 3,
} as const

/**
 * Divisão inteira com arredondamento **meio para longe do zero**, a única
 * regra de arredondamento do domínio.
 *
 * Todo lugar que divide usa esta função: a derivação da 5.1, o consumo da
 * 5.3, o custo por km da 5.4 e a redução de casas dos formatadores da 8.5.
 * Definir a regra uma vez é o que garante que o mesmo par de números nunca
 * arredonde para dois valores diferentes em duas telas.
 *
 * "Meio para longe do zero" é a regra da calculadora e da nota fiscal:
 * `2,5 → 3`, `-2,5 → -3`. Não é a regra do `Math.round` (que leva `-2,5`
 * para `-2`) nem a bancária.
 *
 * A conta é feita sem passar por divisão de ponto flutuante que possa
 * escorregar na fronteira: o quociente inicial vem de uma divisão de
 * `double`, mas o resto é recalculado e corrigido com inteiros, de modo que
 * um erro de uma unidade na estimativa é consertado antes do arredondamento.
 * Exige que dividendo, divisor e o produto `quociente * divisor` caibam em
 * inteiro seguro, o que é verificado.
 */
export function dividirArredondando(dividendo: number, divisor: number): number {
  garantirInteiroSeguro(dividendo, 'dividendo')
  garantirInteiroSeguro(divisor, 'divisor')
  if (divisor === 0) {
    throw new RangeError('dividirArredondando: divisor não pode ser zero')
  }

  const negativo = dividendo < 0 !== divisor < 0
  const a = Math.abs(dividendo)
  const b = Math.abs(divisor)

  // Estimativa por double, depois correção por inteiro. `a / b` pode cair no
  // lado errado de um inteiro exato; os dois ajustes abaixo resolvem, e nunca
  // rodam mais de uma vez.
  let quociente = Math.floor(a / b)
  let resto = a - quociente * b
  while (resto < 0) {
    quociente -= 1
    resto += b
  }
  while (resto >= b) {
    quociente += 1
    resto -= b
  }

  // Meio para longe do zero: `resto / b >= 1/2` sobe. Comparado como
  // `2 * resto >= b` para não introduzir divisão.
  if (2 * resto >= b) quociente += 1

  return negativo ? -quociente : quociente
}

/**
 * Quebra um inteiro da menor unidade nas partes de um decimal, sem nunca
 * passar por ponto flutuante.
 *
 * É a primitiva dos dois únicos lugares que convertem inteiro em decimal
 * (4.5): os formatadores da 8.5, que juntam as partes com vírgula e separador
 * de milhar, e o mapper do sync (13.6), que junta com ponto para o `numeric`
 * do Postgres. Mora aqui para que os dois não possam discordar sobre onde fica
 * a vírgula nem sobre como arredondar.
 *
 * `casasDaUnidade` é quantas casas o inteiro representa — centavo carrega 2.
 * `casasPedidas` é quantas o destino quer. Menos casas arredondam pela regra
 * única do domínio; mais casas escalam sem inventar precisão.
 */
export function partesDecimais(
  valor: number,
  casasDaUnidade: number,
  casasPedidas: number,
): { negativo: boolean; inteira: string; fracao: string } {
  garantirInteiroSeguro(valor, 'valor a converter')

  let bruto = Math.abs(valor)
  if (casasPedidas < casasDaUnidade) {
    bruto = dividirArredondando(bruto, 10 ** (casasDaUnidade - casasPedidas))
  } else if (casasPedidas > casasDaUnidade) {
    bruto = bruto * 10 ** (casasPedidas - casasDaUnidade)
  }

  // O `padStart` garante o zero antes da vírgula em valor menor que 1: sete
  // centavos precisam virar "0,07", não ",7".
  const digitos = String(bruto).padStart(casasPedidas + 1, '0')
  const corte = digitos.length - casasPedidas

  return {
    negativo: valor < 0,
    inteira: digitos.slice(0, corte),
    fracao: digitos.slice(corte),
  }
}

/**
 * Barreira contra float e contra estouro silencioso do `double`. Um valor
 * fracionário chegando aqui é bug de quem chamou: significa que alguém
 * dividiu por 100 antes da hora.
 */
export function garantirInteiroSeguro(valor: number, nome: string): void {
  if (!Number.isSafeInteger(valor)) {
    throw new RangeError(
      `${nome} precisa ser inteiro seguro, recebido ${String(valor)}`,
    )
  }
}
