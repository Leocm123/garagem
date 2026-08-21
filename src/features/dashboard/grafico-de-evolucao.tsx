import { lazy, Suspense } from 'react'

import type { Abastecimento, Mes } from '@/dominio'

/**
 * O gráfico da 6.4 em chunk separado.
 *
 * O Recharts é a maior dependência do projeto, e é usada em dois blocos que
 * ficam abaixo da dobra: a evolução do dashboard e a do detalhe do veículo.
 * Carregá-la junto com o app atrasaria o primeiro desenho de todas as telas,
 * inclusive o formulário de registro, que é o caminho que a 1.3 manda ser o mais
 * rápido do app.
 *
 * O espaço reservado tem a altura final, então a chegada do gráfico não empurra
 * o conteúdo de lugar.
 */
const Evolucao = lazy(async () => {
  const modulo = await import('@/features/dashboard/evolucao')
  return { default: modulo.Evolucao }
})

export function GraficoDeEvolucao(props: {
  abastecimentos: readonly Abastecimento[]
  mesFinal: Mes
}) {
  return (
    <Suspense fallback={<div className="h-40" aria-hidden />}>
      <Evolucao {...props} />
    </Suspense>
  )
}
