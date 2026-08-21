import { useMemo } from 'react'

import {
  custoPorKm,
  formatarCustoPorKm,
  formatarDataCurta,
  formatarMes,
  formatarMoeda,
  formatarProporcao,
  formatarVariacaoMensal,
  mesAnterior,
  mesDeHoje,
  mesSeguinte,
  noMes,
  ordenarRegistros,
  somarValores,
  type Abastecimento,
  type Mes,
  type Usuario,
  type Veiculo,
} from '@/dominio'
import { Button } from '@/ui/button'
import { CORES_VEICULO } from '@/ui/cores-veiculo'
import { GraficoDeEvolucao } from '@/features/dashboard/grafico-de-evolucao'

/**
 * O Início (6.4).
 *
 * **A ordem vertical é exata e está escrita na especificação.** Cabeçalho com
 * seletor de mês, total do mês, quebra por veículo, quebra por pessoa, últimos
 * abastecimentos, evolução. Nesta ordem, sem reordenar por conveniência de
 * layout.
 *
 * **A tela não decide se uma métrica aparece.** O domínio devolve `null` quando
 * não há dado suficiente (5.3, 5.4) e o único teste feito aqui é esse. Contar
 * registros, comparar odômetros ou verificar se o resultado é zero seria
 * reimplementar o critério, e regra de negócio em dois lugares diverge com o
 * tempo — foi por isso que a 6.4 e a 6.6 foram reescritas.
 */

type Props = {
  mes: Mes
  aoTrocarMes: (mes: Mes) => void
  abastecimentos: readonly Abastecimento[]
  veiculos: readonly Veiculo[]
  usuarios: readonly Usuario[]
  pendentes: Set<string>
  aoRegistrar: () => void
  aoAbrirHistorico: () => void
  aoAbrirRegistro: (id: string) => void
}

export function Inicio({
  mes,
  aoTrocarMes,
  abastecimentos,
  veiculos,
  usuarios,
  pendentes,
  aoRegistrar,
  aoAbrirHistorico,
  aoAbrirRegistro,
}: Props) {
  const doMes = useMemo(() => noMes(abastecimentos, mes), [abastecimentos, mes])
  const doMesAnterior = useMemo(
    () => noMes(abastecimentos, mesAnterior(mes)),
    [abastecimentos, mes],
  )

  const total = somarValores(doMes)
  const totalAnterior = somarValores(doMesAnterior)
  const vazio = doMes.length === 0

  // `null` quando o mês anterior não teve gasto (8.5). A tela não verifica o
  // mês anterior: quem decide é o domínio, e o único teste feito aqui é o
  // `null` — como para consumo e custo por km.
  const variacao = formatarVariacaoMensal(total, totalAnterior)

  return (
    <div className="flex flex-col gap-8">
      {/* 1. Cabeçalho: seletor de mês, mês corrente por padrão. */}
      <header className="flex items-center justify-between">
        <Button
          variant="ghost"
          size="icon"
          aria-label="Mês anterior"
          onClick={() => aoTrocarMes(mesAnterior(mes))}
        >
          ‹
        </Button>
        <h2 className="text-sm font-medium">{formatarMes(mes)}</h2>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Mês seguinte"
          // Mês futuro não tem o que mostrar: data futura é bloqueada (5.6).
          disabled={mes >= mesDeHoje()}
          onClick={() => aoTrocarMes(mesSeguinte(mes))}
        >
          ›
        </Button>
      </header>

      {/* Estado vazio: substitui os blocos 2 a 5 por uma mensagem com ação (6.4, 8.6). */}
      {vazio ? (
        <section className="flex flex-col items-center gap-4 py-8 text-center">
          <p className="text-sm text-muted-foreground">
            Nenhum abastecimento em {formatarMes(mes)}.
          </p>
          <Button size="lg" className="h-11" onClick={aoRegistrar}>
            Registrar abastecimento
          </Button>
        </section>
      ) : (
        <>
          {/* 2. Total do mês: o maior elemento tipográfico do app (8.4). */}
          <section>
            <p className="text-4xl font-semibold tracking-tight tabular-nums">
              {formatarMoeda(total)}
            </p>
            <p className="mt-1 text-sm text-muted-foreground tabular-nums">
              {doMes.length} {doMes.length === 1 ? 'abastecimento' : 'abastecimentos'}
              {variacao !== null && ` · ${variacao} contra o mês anterior`}
            </p>
          </section>

          {/* 3. Quebra por veículo, por valor decrescente. */}
          <QuebraPorVeiculo
            registros={doMes}
            veiculos={veiculos}
            total={total}
          />

          {/* 4. Quebra por pessoa. */}
          <QuebraPorPessoa registros={doMes} usuarios={usuarios} />

          {/* 5. Últimos abastecimentos: 5 mais recentes. */}
          <section className="flex flex-col gap-2">
            <div className="flex items-baseline justify-between">
              <h3 className="text-sm font-medium">Últimos abastecimentos</h3>
              <Button variant="link" size="xs" onClick={aoAbrirHistorico}>
                Ver tudo
              </Button>
            </div>
            {ordenarRegistros(doMes)
              .reverse()
              .slice(0, 5)
              .map((linha) => {
                const veiculo = veiculos.find((item) => item.id === linha.veiculo_id)
                return (
                  <button
                    key={linha.id}
                    type="button"
                    onClick={() => aoAbrirRegistro(linha.id)}
                    className="flex items-center justify-between gap-3 rounded-lg border bg-card px-3 py-2.5 text-left"
                  >
                    <span className="flex items-center gap-2">
                      <span
                        aria-hidden
                        className="size-2 shrink-0 rounded-full"
                        style={{
                          backgroundColor:
                            veiculo === undefined
                              ? 'transparent'
                              : CORES_VEICULO[veiculo.cor].hex,
                        }}
                      />
                      <span className="text-sm">{veiculo?.apelido ?? 'Veículo'}</span>
                      <span className="text-xs text-muted-foreground tabular-nums">
                        {formatarDataCurta(linha.data)}
                      </span>
                      {pendentes.has(linha.id) && (
                        <span
                          className="text-xs text-muted-foreground"
                          title="Ainda não sincronizado"
                        >
                          ☁
                        </span>
                      )}
                    </span>
                    <span className="text-sm font-medium tabular-nums">
                      {formatarMoeda(linha.valor_total)}
                    </span>
                  </button>
                )
              })}
          </section>
        </>
      )}

      {/* 6. Evolução: seis meses, total da casa. Fica de pé mesmo no mês vazio. */}
      <GraficoDeEvolucao abastecimentos={abastecimentos} mesFinal={mes} />
    </div>
  )
}

function QuebraPorVeiculo({
  registros,
  veiculos,
  total,
}: {
  registros: readonly Abastecimento[]
  veiculos: readonly Veiculo[]
  total: number
}) {
  const linhas = veiculos
    .map((veiculo) => {
      const doVeiculo = registros.filter((linha) => linha.veiculo_id === veiculo.id)
      return {
        veiculo,
        valor: somarValores(doVeiculo),
        // 5.4 devolve null quando não há dois odômetros no período, e é isso
        // que decide se o R$/km aparece. A tela não recalcula o critério.
        custo: custoPorKm(doVeiculo),
      }
    })
    .filter((linha) => linha.valor > 0)
    .sort((a, b) => b.valor - a.valor)

  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-sm font-medium">Por veículo</h3>
      {linhas.map(({ veiculo, valor, custo }) => (
        <article
          key={veiculo.id}
          className="flex items-stretch overflow-hidden rounded-lg border bg-card"
        >
          {/* 8.2: barra de 3 a 4px na lateral, que é onde a cor de identidade vive. */}
          <span
            aria-hidden
            className="w-1 shrink-0"
            style={{ backgroundColor: CORES_VEICULO[veiculo.cor].hex }}
          />
          <div className="flex flex-1 items-center justify-between px-3 py-3">
            <div>
              <p className="text-sm font-medium">{veiculo.apelido}</p>
              {custo !== null && (
                <p className="text-xs text-muted-foreground tabular-nums">
                  {formatarCustoPorKm(custo)}
                </p>
              )}
            </div>
            <div className="text-right">
              <p className="font-semibold tabular-nums">{formatarMoeda(valor)}</p>
              <p className="text-xs text-muted-foreground tabular-nums">
                {formatarProporcao(valor, total)}
              </p>
            </div>
          </div>
        </article>
      ))}
    </section>
  )
}

/**
 * 4. Quebra por pessoa: nome e valor pago no período.
 *
 * Por `pagante_id`, não por quem registrou. E é informativo: a seção 2 é
 * explícita em que não existe divisão de despesa, saldo nem dívida.
 */
function QuebraPorPessoa({
  registros,
  usuarios,
}: {
  registros: readonly Abastecimento[]
  usuarios: readonly Usuario[]
}) {
  const linhas = usuarios
    .map((usuario) => ({
      usuario,
      valor: somarValores(registros.filter((linha) => linha.pagante_id === usuario.id)),
    }))
    .filter((linha) => linha.valor > 0)
    .sort((a, b) => b.valor - a.valor)

  if (linhas.length === 0) return null

  return (
    <section className="flex flex-col gap-1">
      <h3 className="text-sm font-medium">Quem pagou</h3>
      {linhas.map(({ usuario, valor }) => (
        <div key={usuario.id} className="flex items-baseline justify-between py-1">
          <span className="text-sm text-muted-foreground">{usuario.nome}</span>
          <span className="text-sm tabular-nums">{formatarMoeda(valor)}</span>
        </div>
      ))}
    </section>
  )
}
