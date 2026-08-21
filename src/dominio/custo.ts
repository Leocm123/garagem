import type { RegistroDeCalculo } from '@/dominio/registros'
import {
  dividirArredondando,
  type Centavos,
  type MilirreaisPorKm,
} from '@/dominio/unidades'

/**
 * Regra 5.4: custo por quilômetro.
 *
 * ```
 * custo_por_km = soma(valor_total no período)
 *              / (maior_odometro - menor_odometro no período)
 * ```
 *
 * ### Por que o fator é 10
 *
 * ```
 * custo (R$/km) = valor (R$) / km = (centavos / 100) / km
 * ```
 * e como o resultado é guardado em milirreais por km, multiplica-se por 1000:
 * ```
 * milirreais_por_km = centavos * 10 / km
 * ```
 * A unidade é milirreal e não centavo pelo mesmo motivo de `preco_litro`
 * (4.5): `R$ 0,661/km` em centavos seria 66,1, e float é proibido. Três casas
 * de real dão resolução suficiente para comparar veículos, que é a análise que
 * a 6.4 e a 6.6 pedem.
 *
 * ### Onde acontece o arredondamento
 *
 * Em um único ponto: a divisão inteira final, que produz o milirreal por km. A
 * soma dos valores é exata, sendo soma de inteiros.
 *
 * ### O que entra na soma
 *
 * **Todo** `valor_total` do recorte, inclusive de registro sem odômetro. É a
 * leitura literal da 5.4 e é a leitura correta: aquele combustível foi gasto
 * rodando a mesma distância. Já a distância vem só dos registros que têm
 * odômetro, porque são os únicos que a medem.
 */
const FATOR_CUSTO_POR_KM = 10

/** Mínimo de registros com odômetro que a 5.4 exige. */
const MINIMO_DE_ODOMETROS = 2

/**
 * O custo por km do recorte, ou `null` quando não há dado suficiente (5.4).
 *
 * Devolve `null` em três situações, todas com o mesmo efeito na tela — o
 * `R$/km` simplesmente não aparece (6.4):
 *
 * - menos de dois registros com odômetro no período
 * - distância zero, quando o maior e o menor odômetro são iguais. Dois
 *   registros no mesmo odômetro não medem distância, e dividir por zero
 *   produziria `Infinity`, que é o tipo de número que vaza para a tela como
 *   "R$ Infinity/km"
 * - soma de valores não positiva, que o schema já impede mas que não custa
 *   nada descartar aqui
 * - resultado que arredonda para zero, porque `R$ 0,00/km` é ausência de dado
 *   disfarçada de medição
 */
export function custoPorKm(
  registros: readonly RegistroDeCalculo[],
): MilirreaisPorKm | null {
  const odometros: number[] = []
  for (const registro of registros) {
    if (registro.odometro !== null) odometros.push(registro.odometro)
  }
  if (odometros.length < MINIMO_DE_ODOMETROS) return null

  let menor = odometros[0]
  let maior = menor
  for (const odometro of odometros) {
    if (odometro < menor) menor = odometro
    if (odometro > maior) maior = odometro
  }

  const distancia = maior - menor
  if (distancia <= 0) return null

  const total = somarValores(registros)
  if (total <= 0) return null

  const custo = dividirArredondando(total * FATOR_CUSTO_POR_KM, distancia)

  // `R$ 0,00/km` é ausência de dado, não medição (5.4). Mesmo motivo do zero
  // no consumo: ou a métrica tem número exibível, ou é `null`.
  return custo === 0 ? null : custo
}

/**
 * Soma de `valor_total`, exata por ser soma de inteiros. É o número grande do
 * dashboard (6.4) e o total das quebras por veículo e por pessoa, então mora
 * aqui em vez de ser reescrita em cada tela.
 */
export function somarValores(registros: readonly RegistroDeCalculo[]): Centavos {
  let total = 0
  for (const registro of registros) total += registro.valor_total
  return total
}
