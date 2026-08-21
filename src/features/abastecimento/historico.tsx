import { useEffect, useMemo, useRef, useState } from 'react'

import {
  esquemaCombustivel,
  formatarDataCurta,
  formatarMes,
  formatarMoeda,
  mesDaData,
  ordenarRegistros,
  somarValores,
  type Abastecimento,
  type Combustivel,
  type Posto,
  type Usuario,
  type Veiculo,
} from '@/dominio'
import {
  aplicarFiltros,
  SEM_FILTRO,
  type Filtros,
} from '@/features/abastecimento/filtros'
import { CORES_VEICULO } from '@/ui/cores-veiculo'
import { Input } from '@/ui/input'
import { Label } from '@/ui/label'
import { Button } from '@/ui/button'

/**
 * O Histórico (6.7): lista cronológica reversa, agrupada por mês com subtotal em
 * cada cabeçalho de grupo, com os cinco filtros e paginação por scroll infinito.
 *
 * A paginação é de renderização, não de consulta. O `useLiveQuery` já traz a
 * série inteira do Dexie porque nesta escala isso é barato (algumas centenas de
 * linhas por ano); o que o scroll infinito evita é montar mil nós de DOM de uma
 * vez num celular. Paginar a consulta obrigaria a paginar também os subtotais de
 * grupo, que dependem do mês inteiro.
 */

const TAMANHO_DA_PAGINA = 30
type Props = {
  abastecimentos: readonly Abastecimento[]
  veiculos: readonly Veiculo[]
  postos: readonly Posto[]
  usuarios: readonly Usuario[]
  pendentes: Set<string> | undefined
  /** Pré-filtro, para o "histórico filtrado desse veículo" da 6.6. */
  filtroInicial?: Partial<Filtros>
  aoAbrirRegistro: (id: string) => void
}

export function Historico({
  abastecimentos,
  veiculos,
  postos,
  usuarios,
  pendentes,
  filtroInicial,
  aoAbrirRegistro,
}: Props) {
  const [filtros, setFiltros] = useState<Filtros>({ ...SEM_FILTRO, ...filtroInicial })
  const [mostrarFiltros, setMostrarFiltros] = useState(false)
  const [pagina, setPagina] = useState(1)

  const filtrados = useMemo(() => {
    // Cronológica reversa: o mais recente primeiro.
    return ordenarRegistros(aplicarFiltros(abastecimentos, filtros)).reverse()
  }, [abastecimentos, filtros])

  const visiveis = filtrados.slice(0, pagina * TAMANHO_DA_PAGINA)
  const temMais = visiveis.length < filtrados.length

  // Scroll infinito por observador, e não por evento de scroll: o observador não
  // roda a cada pixel e não precisa de throttle.
  const sentinela = useRef<HTMLDivElement | null>(null)
  useEffect(() => {
    const alvo = sentinela.current
    if (alvo === null || !temMais) return

    const observador = new IntersectionObserver((entradas) => {
      if (entradas.some((entrada) => entrada.isIntersecting)) {
        setPagina((atual) => atual + 1)
      }
    })
    observador.observe(alvo)
    return () => observador.disconnect()
  }, [temMais, visiveis.length])

  const grupos = useMemo(() => agruparPorMes(visiveis), [visiveis])

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-baseline justify-between">
        <h2 className="text-sm font-medium">Histórico</h2>
        <Button variant="link" size="xs" onClick={() => setMostrarFiltros(!mostrarFiltros)}>
          {mostrarFiltros ? 'Fechar filtros' : 'Filtrar'}
        </Button>
      </div>

      {mostrarFiltros && (
        <fieldset className="flex flex-col gap-3 rounded-lg border p-3">
          <Selecao
            id="filtro-veiculo"
            rotulo="Veículo"
            valor={filtros.veiculoId}
            opcoes={veiculos.map((item) => ({ valor: item.id, rotulo: item.apelido }))}
            aoMudar={(valor) => setFiltros({ ...filtros, veiculoId: valor })}
          />
          <Selecao
            id="filtro-pessoa"
            rotulo="Quem pagou"
            valor={filtros.pessoaId}
            opcoes={usuarios.map((item) => ({ valor: item.id, rotulo: item.nome }))}
            aoMudar={(valor) => setFiltros({ ...filtros, pessoaId: valor })}
          />
          <Selecao
            id="filtro-posto"
            rotulo="Posto"
            valor={filtros.postoId}
            opcoes={postos.map((item) => ({ valor: item.id, rotulo: item.apelido }))}
            aoMudar={(valor) => setFiltros({ ...filtros, postoId: valor })}
          />
          <Selecao
            id="filtro-combustivel"
            rotulo="Combustível"
            valor={filtros.combustivel}
            opcoes={esquemaCombustivel.options.map((item) => ({
              valor: item,
              rotulo: item,
            }))}
            aoMudar={(valor) =>
              setFiltros({ ...filtros, combustivel: valor as Combustivel | null })
            }
          />
          <div className="grid grid-cols-2 gap-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="filtro-de">De</Label>
              <Input
                id="filtro-de"
                type="date"
                value={filtros.de ?? ''}
                onChange={(evento) =>
                  setFiltros({ ...filtros, de: evento.target.value || null })
                }
                className="h-11 tabular-nums"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="filtro-ate">Até</Label>
              <Input
                id="filtro-ate"
                type="date"
                value={filtros.ate ?? ''}
                onChange={(evento) =>
                  setFiltros({ ...filtros, ate: evento.target.value || null })
                }
                className="h-11 tabular-nums"
              />
            </div>
          </div>
          <Button variant="ghost" size="sm" onClick={() => setFiltros(SEM_FILTRO)}>
            Limpar filtros
          </Button>
        </fieldset>
      )}

      {filtrados.length === 0 && (
        <p className="py-8 text-center text-sm text-muted-foreground">
          Nenhum abastecimento com esses filtros.
        </p>
      )}

      {grupos.map(([mes, linhas]) => (
        <section key={mes} className="flex flex-col gap-1">
          {/* Cabeçalho de grupo com subtotal, como a 6.7 pede. */}
          <header className="flex items-baseline justify-between border-b pb-1">
            <h3 className="text-xs font-medium text-muted-foreground">
              {formatarMes(mes)}
            </h3>
            <span className="text-xs text-muted-foreground tabular-nums">
              {formatarMoeda(somarValores(linhas))}
            </span>
          </header>

          {linhas.map((linha) => {
            const veiculo = veiculos.find((item) => item.id === linha.veiculo_id)
            const posto = postos.find((item) => item.id === linha.posto_id)
            return (
              <button
                key={linha.id}
                type="button"
                onClick={() => aoAbrirRegistro(linha.id)}
                className="flex min-h-11 items-center gap-3 py-1.5 text-left"
              >
                <span className="w-12 shrink-0 text-xs text-muted-foreground tabular-nums">
                  {formatarDataCurta(linha.data)}
                </span>
                <span
                  aria-hidden
                  className="size-2 shrink-0 rounded-full"
                  style={{
                    backgroundColor:
                      veiculo === undefined ? 'transparent' : CORES_VEICULO[veiculo.cor].hex,
                  }}
                />
                <span className="flex-1 truncate text-sm">
                  {veiculo?.apelido ?? 'Veículo'}
                  {posto !== undefined && (
                    <span className="text-muted-foreground"> · {posto.apelido}</span>
                  )}
                </span>
                {pendentes?.has(linha.id) === true && (
                  <span className="text-xs text-muted-foreground" title="Ainda não sincronizado">
                    ☁
                  </span>
                )}
                {/* Critério de aceite 14: valor alinhado à direita, tabular. */}
                <span className="w-24 shrink-0 text-right text-sm font-medium tabular-nums">
                  {formatarMoeda(linha.valor_total)}
                </span>
              </button>
            )
          })}
        </section>
      ))}

      {temMais && <div ref={sentinela} className="h-8" aria-hidden />}
    </div>
  )
}

/**
 * Agrupa em ordem reversa preservando a ordem de entrada, que já é a da 6.7. Um
 * `Map` mantém a ordem de inserção, então não há reordenação implícita aqui.
 */
function agruparPorMes(
  registros: readonly Abastecimento[],
): [string, Abastecimento[]][] {
  const grupos = new Map<string, Abastecimento[]>()
  for (const linha of registros) {
    const mes = mesDaData(linha.data)
    const atual = grupos.get(mes)
    if (atual === undefined) grupos.set(mes, [linha])
    else atual.push(linha)
  }
  return [...grupos.entries()]
}

function Selecao({
  id,
  rotulo,
  valor,
  opcoes,
  aoMudar,
}: {
  id: string
  rotulo: string
  valor: string | null
  opcoes: { valor: string; rotulo: string }[]
  aoMudar: (valor: string | null) => void
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{rotulo}</Label>
      <select
        id={id}
        value={valor ?? ''}
        onChange={(evento) => aoMudar(evento.target.value || null)}
        className="h-11 rounded-lg border border-input bg-transparent px-2.5 text-sm capitalize"
      >
        <option value="">Todos</option>
        {opcoes.map((opcao) => (
          <option key={opcao.valor} value={opcao.valor}>
            {opcao.rotulo}
          </option>
        ))}
      </select>
    </div>
  )
}
