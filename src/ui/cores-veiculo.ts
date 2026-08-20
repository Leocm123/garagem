/**
 * Paleta fechada de oito cores de veículo (seção 8.2). Sem color picker
 * livre: as oito foram escolhidas para garantir contraste e distinção
 * mútua, e a cor é escolhida na criação do veículo.
 *
 * O hex fica aqui apenas para consumo por API que não aceita classe de
 * CSS, como o preenchimento de barra do Recharts. Na interface, usar a
 * classe utilitária correspondente.
 */
export const CORES_VEICULO = {
  azul: { rotulo: 'Azul', hex: '#2563EB' },
  verde: { rotulo: 'Verde', hex: '#059669' },
  ambar: { rotulo: 'Âmbar', hex: '#D97706' },
  vermelho: { rotulo: 'Vermelho', hex: '#DC2626' },
  roxo: { rotulo: 'Roxo', hex: '#7C3AED' },
  ciano: { rotulo: 'Ciano', hex: '#0891B2' },
  rosa: { rotulo: 'Rosa', hex: '#DB2777' },
  ardosia: { rotulo: 'Ardósia', hex: '#475569' },
} as const

export type CorVeiculo = keyof typeof CORES_VEICULO

export const CORES_VEICULO_LISTA = Object.keys(CORES_VEICULO) as CorVeiculo[]
