import type { Abastecimento, Combustivel } from '@/dominio'

/**
 * Os cinco filtros do histórico (6.7): veículo, pessoa, posto, combustível e
 * intervalo de datas.
 *
 * Função pura em módulo próprio, e não dentro do componente, por dois motivos:
 * ela é testável sem DOM, e a comparação de data por string só funciona porque
 * `data` é `AAAA-MM-DD` (4.5) — o tipo de coisa que alguém "conserta" para
 * `new Date()` um dia, reintroduzindo fuso onde não havia.
 */
export type Filtros = {
  veiculoId: string | null
  pessoaId: string | null
  postoId: string | null
  combustivel: Combustivel | null
  de: string | null
  ate: string | null
}

export const SEM_FILTRO: Filtros = {
  veiculoId: null,
  pessoaId: null,
  postoId: null,
  combustivel: null,
  de: null,
  ate: null,
}

export function aplicarFiltros(
  registros: readonly Abastecimento[],
  filtros: Filtros,
): Abastecimento[] {
  return registros.filter((linha) => {
    if (filtros.veiculoId !== null && linha.veiculo_id !== filtros.veiculoId) return false
    if (filtros.pessoaId !== null && linha.pagante_id !== filtros.pessoaId) return false
    if (filtros.postoId !== null && linha.posto_id !== filtros.postoId) return false
    if (filtros.combustivel !== null && linha.combustivel !== filtros.combustivel) {
      return false
    }
    if (filtros.de !== null && linha.data < filtros.de) return false
    if (filtros.ate !== null && linha.data > filtros.ate) return false
    return true
  })
}

