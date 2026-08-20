import {
  dividirArredondando,
  type Centavos,
  type Mililitros,
  type MilirreaisPorLitro,
} from '@/dominio/unidades'

/**
 * Regra 5.1: derivação do trio `valor_total`, `litros` e `preco_litro`, que é
 * matematicamente redundante. `valor_total` é sempre obrigatório.
 *
 * ### Por que o fator é 10.000
 *
 * ```
 * preço (R$/L) = valor (R$) / litros (L)
 *              = (centavos / 100) / (mililitros / 1000)
 *              = centavos * 10 / mililitros          [R$/L]
 * ```
 * e como o preço é guardado em milirreais por litro, multiplica-se por 1000:
 * ```
 * milirreais_por_litro = centavos * 10.000 / mililitros
 * ```
 * O mesmo fator resolve o caminho inverso, porque a relação é simétrica:
 * ```
 * mililitros = centavos * 10.000 / milirreais_por_litro
 * ```
 *
 * ### Onde acontece o arredondamento
 *
 * Em um único ponto por derivação, na divisão inteira de
 * `dividirArredondando`. O resultado sai direto na unidade de destino, então
 * arredondar para milirreais **é** arredondar para 3 casas de real, e
 * arredondar para mililitros **é** arredondar para 3 casas de litro, que são
 * exatamente as 3 casas que a 5.1 pede. Não existe segundo arredondamento
 * depois, nem intermediário antes.
 *
 * O maior dividendo possível é `9.999.999 * 10.000 = 1e11`, bem dentro do
 * inteiro seguro do JavaScript.
 */
const FATOR_VALOR_LITROS_PRECO = 10_000

/** Tolerância da regra 5.1 item 3, em pontos percentuais. */
const TOLERANCIA_PERCENTUAL = 1

/** `preco_litro = valor_total / litros`, arredondado para 3 casas (5.1.1). */
export function derivarPrecoLitro(
  valorTotal: Centavos,
  litros: Mililitros,
): MilirreaisPorLitro {
  return dividirArredondando(valorTotal * FATOR_VALOR_LITROS_PRECO, litros)
}

/** `litros = valor_total / preco_litro`, arredondado para 3 casas (5.1.2). */
export function derivarLitros(
  valorTotal: Centavos,
  precoLitro: MilirreaisPorLitro,
): Mililitros {
  return dividirArredondando(valorTotal * FATOR_VALOR_LITROS_PRECO, precoLitro)
}

/**
 * A inconsistência da 5.1 item 3, quando os três campos foram digitados e não
 * fecham. Carrega os dois preços para a tela poder dizer qual valor foi
 * substituído por qual, em vez de só avisar que "havia divergência".
 */
export type InconsistenciaDoTrio = {
  /** O que a pessoa digitou e foi descartado. */
  preco_litro_informado: MilirreaisPorLitro
  /** O que `valor_total / litros` produz, e que passou a valer. */
  preco_litro_derivado: MilirreaisPorLitro
}

export type Derivacao = {
  valor_total: Centavos
  litros: Mililitros | null
  preco_litro: MilirreaisPorLitro | null
  /**
   * `null` quando não houve divergência acima de 1%, inclusive quando não
   * havia nada para comparar. Preenchido obriga a tela a exibir o aviso da
   * 5.1 item 3.
   */
  inconsistencia: InconsistenciaDoTrio | null
}

export type EntradaDaDerivacao = {
  valor_total: Centavos
  litros: Mililitros | null
  preco_litro: MilirreaisPorLitro | null
}

/**
 * Fecha o trio da 5.1 a partir do que foi digitado.
 *
 * Os quatro casos da regra, na ordem da especificação:
 *
 * 1. só `litros` → deriva `preco_litro`
 * 2. só `preco_litro` → deriva `litros`
 * 3. os dois → respeita o que foi digitado, e só recalcula se a divergência
 *    passar de 1%. Nesse caso `valor_total` e `litros` têm prioridade, e o
 *    `preco_litro` digitado é substituído pelo derivado
 * 4. nenhum dos dois → os dois ficam nulos e o abastecimento entra apenas nos
 *    totais de gasto
 */
export function derivar(entrada: EntradaDaDerivacao): Derivacao {
  const { valor_total, litros, preco_litro } = entrada

  if (litros !== null && preco_litro === null) {
    return {
      valor_total,
      litros,
      preco_litro: derivarPrecoLitro(valor_total, litros),
      inconsistencia: null,
    }
  }

  if (litros === null && preco_litro !== null) {
    return {
      valor_total,
      litros: derivarLitros(valor_total, preco_litro),
      preco_litro,
      inconsistencia: null,
    }
  }

  if (litros !== null && preco_litro !== null) {
    const derivado = derivarPrecoLitro(valor_total, litros)
    if (!divergeAcimaDaTolerancia(derivado, preco_litro)) {
      return { valor_total, litros, preco_litro, inconsistencia: null }
    }
    return {
      valor_total,
      litros,
      preco_litro: derivado,
      inconsistencia: {
        preco_litro_informado: preco_litro,
        preco_litro_derivado: derivado,
      },
    }
  }

  return { valor_total, litros: null, preco_litro: null, inconsistencia: null }
}

/**
 * "Inconsistência maior que 1%" (5.1.3), medida sobre o preço derivado de
 * `valor_total / litros`, que é o lado que a regra manda priorizar.
 *
 * Comparação só com inteiros — `|derivado - informado| * 100 > derivado * 1` é
 * o mesmo que `|derivado - informado| / derivado > 1%` sem produzir fração.
 * Exatamente 1% não é "maior que 1%" e não dispara aviso.
 */
function divergeAcimaDaTolerancia(
  derivado: MilirreaisPorLitro,
  informado: MilirreaisPorLitro,
): boolean {
  return Math.abs(derivado - informado) * 100 > derivado * TOLERANCIA_PERCENTUAL
}
