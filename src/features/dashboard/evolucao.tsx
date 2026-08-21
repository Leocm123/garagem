import { Bar, BarChart, Cell, ResponsiveContainer, XAxis } from 'recharts'

import {
  formatarMes,
  formatarMoeda,
  serieDeEvolucao,
  type Abastecimento,
  type Mes,
} from '@/dominio'

/**
 * Bloco 6 da 6.4: gráfico de barras dos últimos seis meses, total da casa.
 *
 * **A tela não decide se o bloco aparece.** `serieDeEvolucao` devolve `null`
 * abaixo do mínimo de dois meses com gasto da 6.4, e o único teste feito aqui é
 * esse — a mesma regra que já vale para consumo e custo por km. Contar meses
 * não-zerados aqui seria reimplementar o critério em cima da tela, que é
 * exatamente onde a 6.4 proíbe que ele more.
 *
 * A guarda vale para os dois usos do componente, o dashboard e o detalhe do
 * veículo (6.6), porque está antes dos dois.
 *
 * Sem cor de identidade aqui de propósito. A 8.2 reserva a paleta de veículo
 * para responder "de qual veículo é isso", e este gráfico é da casa inteira —
 * pintar as barras de azul faria parecer que são do veículo azul. O mês em foco
 * se distingue por opacidade, que é hierarquia por peso e não por cor (8.1).
 *
 * Os valores continuam em centavos até o último instante: o eixo não é
 * desenhado e o rótulo sai de `formatarMoeda`, então nenhum valor monetário
 * passa por float para virar pixel. O rótulo de três letras é o formato de eixo
 * da 8.5, que existe só aqui, onde a largura de uma barra é todo o espaço.
 */

export function Evolucao({
  abastecimentos,
  mesFinal,
}: {
  abastecimentos: readonly Abastecimento[]
  mesFinal: Mes
}) {
  const serie = serieDeEvolucao(abastecimentos, mesFinal)
  if (serie === null) return null

  const dados = serie.pontos.map((ponto) => ({
    ...ponto,
    rotulo: formatarMes(ponto.mes).slice(0, 3),
  }))

  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-sm font-medium">Evolução</h3>
      <div className="h-32 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={dados} margin={{ top: 4, right: 0, bottom: 0, left: 0 }}>
            <XAxis
              dataKey="rotulo"
              tickLine={false}
              axisLine={false}
              tick={{ fontSize: 11, fill: 'var(--color-muted-foreground)' }}
            />
            <Bar dataKey="total" radius={[3, 3, 0, 0]} isAnimationActive={false}>
              {dados.map((ponto) => (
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
      {/* A escala do gráfico, que não tem eixo vertical para dar (6.4). */}
      <p className="text-xs text-muted-foreground tabular-nums">
        Maior mês da série: {formatarMoeda(serie.maior)}
      </p>
    </section>
  )
}
