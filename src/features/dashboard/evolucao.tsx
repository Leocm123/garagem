import { Bar, BarChart, Cell, ResponsiveContainer, XAxis } from 'recharts'

import {
  formatarMes,
  formatarMoeda,
  mesesAte,
  noMes,
  somarValores,
  type Abastecimento,
  type Mes,
} from '@/dominio'

/**
 * Bloco 6 da 6.4: gráfico de barras dos últimos seis meses, total da casa.
 *
 * Sem cor de identidade aqui de propósito. A 8.2 reserva a paleta de veículo
 * para responder "de qual veículo é isso", e este gráfico é da casa inteira —
 * pintar as barras de azul faria parecer que são do veículo azul. O mês em foco
 * se distingue por opacidade, que é hierarquia por peso e não por cor (8.1).
 *
 * Os valores continuam em centavos até o último instante: o eixo não é
 * desenhado e o rótulo sai de `formatarMoeda`, então nenhum valor monetário
 * passa por float para virar pixel.
 */

const MESES_NA_EVOLUCAO = 6

export function Evolucao({
  abastecimentos,
  mesFinal,
}: {
  abastecimentos: readonly Abastecimento[]
  mesFinal: Mes
}) {
  const serie = mesesAte(mesFinal, MESES_NA_EVOLUCAO).map((mes) => ({
    mes,
    rotulo: formatarMes(mes).slice(0, 3),
    total: somarValores(noMes(abastecimentos, mes)),
  }))

  const maior = Math.max(...serie.map((ponto) => ponto.total))
  if (maior === 0) return null

  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-sm font-medium">Evolução</h3>
      <div className="h-32 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={serie} margin={{ top: 4, right: 0, bottom: 0, left: 0 }}>
            <XAxis
              dataKey="rotulo"
              tickLine={false}
              axisLine={false}
              tick={{ fontSize: 11, fill: 'var(--color-muted-foreground)' }}
            />
            <Bar dataKey="total" radius={[3, 3, 0, 0]} isAnimationActive={false}>
              {serie.map((ponto) => (
                <Cell
                  key={ponto.mes}
                  fill="var(--color-foreground)"
                  fillOpacity={ponto.mes === mesFinal ? 0.85 : 0.25}
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <p className="text-xs text-muted-foreground tabular-nums">
        Maior mês da série: {formatarMoeda(maior)}
      </p>
    </section>
  )
}
