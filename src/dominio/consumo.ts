import { ordenarRegistros, type RegistroDeCalculo } from '@/dominio/registros'
import {
  dividirArredondando,
  type MilesimosDeKmPorLitro,
  type Mililitros,
  type Quilometros,
} from '@/dominio/unidades'

/**
 * Regra 5.3: consumo médio pelo método tanque a tanque.
 *
 * ### Por que o fator é 1.000.000
 *
 * ```
 * consumo (km/L) = distância (km) / litros (L)
 *                = km / (mililitros / 1000)
 *                = km * 1000 / mililitros            [km/L]
 * ```
 * e como o consumo é guardado em milésimos de km/L, multiplica-se por 1000:
 * ```
 * milesimos_de_km_por_litro = km * 1.000.000 / mililitros
 * ```
 *
 * ### Onde acontece o arredondamento
 *
 * Em um único ponto: a divisão inteira final, que produz o milésimo de km/L.
 * A média de vários intervalos **não** arredonda cada intervalo para depois
 * somar; ela soma as distâncias e os litros em inteiro exato e divide uma vez
 * só. Isso é o que a 5.3 quer com "média ponderada de todos os intervalos
 * válidos, não a média simples": ponderar por litro é exatamente
 * `soma(km) / soma(L)`, e como efeito colateral só existe um arredondamento no
 * caminho todo.
 *
 * A exibição com 1 casa é assunto do formatador da 8.5, que arredonda de novo
 * na hora de escrever na tela e nunca antes.
 *
 * O maior dividendo possível é `9.999.999 * 1.000.000 = 1e13`, dentro do
 * inteiro seguro do JavaScript.
 */
const FATOR_CONSUMO = 1_000_000

/**
 * Consumo com o aviso de aproximação **acoplado ao número**.
 *
 * O flag não é um segundo retorno nem uma propriedade de outro objeto de
 * propósito: não existe maneira de chegar em `valor` sem passar por este
 * objeto, então não existe maneira de exibir um consumo aproximado como se
 * fosse exato. A 5.3 e a 6.6 exigem o aviso quando houver parcial no
 * intervalo, e o tipo é o que garante que ele não seja esquecido.
 */
export type ConsumoMedio = {
  /** Em milésimos de km/L. Ver `MilesimosDeKmPorLitro`. */
  valor: MilesimosDeKmPorLitro
  /**
   * `true` quando algum intervalo usado teve abastecimento no meio, o que
   * torna o litro do intervalo uma soma e não uma medição (5.3).
   */
  aproximado: boolean
}

/** Um intervalo tanque a tanque válido, entre dois cheios com odômetro. */
export type IntervaloDeConsumo = {
  /** Odômetro do cheio que abre o intervalo. */
  odometro_inicial: Quilometros
  /** Odômetro do cheio que fecha o intervalo. */
  odometro_final: Quilometros
  /** `odometro_final - odometro_inicial`, sempre positivo. */
  distancia: Quilometros
  /**
   * Litros de todos os abastecimentos do intervalo, parciais incluídos, com o
   * cheio que fecha (5.3). O que abre o intervalo não entra: o combustível
   * dele foi gasto antes.
   */
  litros: Mililitros
  /** Houve mais de um abastecimento no intervalo. */
  aproximado: boolean
}

/** Um abastecimento só fecha intervalo se é cheio e tem odômetro (5.3). */
function fechaIntervalo(registro: RegistroDeCalculo): boolean {
  return registro.tanque_cheio && registro.odometro !== null
}

/**
 * Os intervalos tanque a tanque válidos, em ordem cronológica.
 *
 * Um abastecimento marcado como cheio mas **sem odômetro** não fecha
 * intervalo: sem odômetro não há distância. Ele não é descartado, entra no
 * intervalo corrente como se fosse parcial, somando litro e tornando o
 * resultado aproximado. É o tratamento honesto, porque o tanque foi enchido de
 * verdade e aquele combustível foi gasto na distância medida.
 *
 * Um intervalo é descartado quando **algum abastecimento dele está sem
 * litros**: a soma sairia menor que o volume real e o consumo alto para cima.
 * Melhor não ter número do que ter número errado, na mesma linha da 5.3, que
 * manda o bloco não aparecer em vez de mostrar placeholder. Nesse caso o cheio
 * que fechou abre o intervalo seguinte normalmente — o problema estava no meio,
 * não nele.
 *
 * Odômetro regressivo é tratado diferente. Um cheio com odômetro **menor ou
 * igual** ao da âncora não fecha nada e também **não vira a nova âncora**: o
 * combustível dele continua no intervalo corrente e o próximo cheio ainda mede
 * contra a âncora antiga. Re-ancorar num valor que a 5.5 já suspeita de erro de
 * digitação produziria a distância errada no intervalo seguinte, e um único
 * dígito trocado bastaria para o veículo exibir um consumo absurdo. Se o
 * odômetro foi de fato reiniciado, o efeito é o intervalo deixar de fechar, que
 * é a ausência de número que a 5.3 prefere.
 *
 * Descartar é sempre por intervalo, nunca por veículo: os outros intervalos do
 * mesmo veículo continuam valendo.
 */
export function intervalosDeConsumo(
  registros: readonly RegistroDeCalculo[],
): IntervaloDeConsumo[] {
  const ordenados = ordenarRegistros(registros)
  const intervalos: IntervaloDeConsumo[] = []

  let abertura: RegistroDeCalculo | null = null
  let noIntervalo: RegistroDeCalculo[] = []

  for (const registro of ordenados) {
    if (abertura === null) {
      // Antes do primeiro cheio com odômetro não há intervalo nenhum: não se
      // sabe de onde o combustível veio.
      if (fechaIntervalo(registro)) abertura = registro
      continue
    }

    noIntervalo.push(registro)
    if (!fechaIntervalo(registro)) continue

    // Odômetro regressivo ou repetido: não fecha e não re-ancora. Os litros
    // deste registro seguem no intervalo corrente.
    if (distanciaEntre(abertura, registro) <= 0) continue

    const intervalo = montarIntervalo(abertura, noIntervalo)
    if (intervalo !== null) intervalos.push(intervalo)

    // O cheio que fecha um intervalo abre o seguinte, mesmo quando o intervalo
    // foi descartado por falta de litros no meio.
    abertura = registro
    noIntervalo = []
  }

  return intervalos
}

/**
 * Distância entre dois registros que têm odômetro. Zero quando algum não tem,
 * o que faz o chamador tratar o caso como não calculável.
 */
function distanciaEntre(
  abertura: RegistroDeCalculo,
  fechamento: RegistroDeCalculo,
): Quilometros {
  if (abertura.odometro === null || fechamento.odometro === null) return 0
  return fechamento.odometro - abertura.odometro
}

function montarIntervalo(
  abertura: RegistroDeCalculo,
  noIntervalo: readonly RegistroDeCalculo[],
): IntervaloDeConsumo | null {
  const fechamento = noIntervalo[noIntervalo.length - 1]
  const distancia = distanciaEntre(abertura, fechamento)
  // Garantido pelo chamador, que só chega aqui com distância positiva.
  if (abertura.odometro === null || fechamento.odometro === null) return null
  if (distancia <= 0) return null

  let litros = 0
  for (const registro of noIntervalo) {
    if (registro.litros === null) return null
    litros += registro.litros
  }
  if (litros <= 0) return null

  return {
    odometro_inicial: abertura.odometro,
    odometro_final: fechamento.odometro,
    distancia,
    litros,
    aproximado: noIntervalo.length > 1,
  }
}

/**
 * O consumo médio do veículo, ou `null` quando não há dois cheios com
 * odômetro que produzam um intervalo válido (5.3).
 *
 * `null` é o retorno explícito de "não tem dado suficiente", nunca zero e
 * nunca `NaN`. É o que faz a 6.4 valer sem depender de disciplina de quem
 * escreve a tela: o tipo obriga o componente a tratar a ausência, e o caminho
 * natural desse tratamento é não renderizar o bloco.
 */
export function consumoMedio(
  registros: readonly RegistroDeCalculo[],
): ConsumoMedio | null {
  const intervalos = intervalosDeConsumo(registros)
  if (intervalos.length === 0) return null

  let distancia = 0
  let litros = 0
  let aproximado = false
  for (const intervalo of intervalos) {
    distancia += intervalo.distancia
    litros += intervalo.litros
    aproximado = aproximado || intervalo.aproximado
  }

  const valor = dividirArredondando(distancia * FATOR_CONSUMO, litros)

  // Zero não é consumo, é ausência de consumo (5.3). Só acontece com
  // combinação absurda de volume e distância, mas devolver zero furaria a
  // promessa de que a métrica ou tem número exibível ou é `null`.
  return valor === 0 ? null : { valor, aproximado }
}
