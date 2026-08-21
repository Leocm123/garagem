import { somarValores } from '@/dominio/custo'
import { mesesAte, noMes, type Mes } from '@/dominio/periodo'
import type { RegistroDeCalculo } from '@/dominio/registros'
import type { Centavos } from '@/dominio/unidades'

/**
 * A série do bloco 6 da 6.4, e a decisão de o bloco aparecer ou não.
 *
 * Mora no domínio, e não no componente, pela regra que a 6.4 escreve no
 * próprio parágrafo final: quem decide se a métrica aparece é o domínio. A
 * condição aqui não é sobre pixel nem sobre layout, é sobre a série ter
 * conteúdo — e uma condição dessas escrita na tela é uma condição que ninguém
 * testa.
 *
 * **Devolve `null` abaixo de dois meses com gasto**, que é o mínimo da 6.4.
 * Evolução é uma afirmação sobre mudança, e um ponto não tem mudança para
 * mostrar: com um mês só, o gráfico é uma barra isolada entre cinco vazias e o
 * rótulo do maior mês repete o número que a barra já é.
 *
 * Os totais saem em centavos inteiros, como todo o resto do domínio (13.8). A
 * conversão para pixel e para texto acontece depois, na tela e no formatador.
 */

/** Os seis meses da 6.4, bloco 6. */
export const MESES_NA_EVOLUCAO = 6

/** O mínimo da 6.4 para o bloco ter conteúdo. */
export const MESES_COM_GASTO_MINIMOS = 2

export type PontoDaEvolucao = {
  mes: Mes
  total: Centavos
}

export type SerieDeEvolucao = {
  pontos: PontoDaEvolucao[]
  /**
   * O maior total da série, que é a escala do gráfico. Vem junto porque a tela
   * não deve varrer os pontos de novo para achá-lo, e porque ele é o número
   * que o rótulo da 6.4 exibe.
   */
  maior: Centavos
}

export function serieDeEvolucao(
  registros: readonly RegistroDeCalculo[],
  mesFinal: Mes,
  quantidade: number = MESES_NA_EVOLUCAO,
): SerieDeEvolucao | null {
  const pontos = mesesAte(mesFinal, quantidade).map((mes) => ({
    mes,
    total: somarValores(noMes(registros, mes)),
  }))

  const comGasto = pontos.filter((ponto) => ponto.total > 0)
  if (comGasto.length < MESES_COM_GASTO_MINIMOS) return null

  return {
    pontos,
    maior: Math.max(...pontos.map((ponto) => ponto.total)),
  }
}
