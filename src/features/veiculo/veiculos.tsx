import { useMemo, useState } from 'react'

import { cliente } from '@/dados/cliente'
import { comoErro, mensagemDoErro } from '@/dados/erro'
import { sincronizar } from '@/dados/sync'
import {
  consumoMedio,
  custoPorKm,
  formatarConsumo,
  formatarCustoPorKm,
  formatarMoeda,
  mesDeHoje,
  noMes,
  somarValores,
  veiculoEstaAtivo,
  type Abastecimento,
  type Mes,
  type PapelUsuario,
  type Veiculo,
} from '@/dominio'
import { Button } from '@/ui/button'
import { CORES_VEICULO } from '@/ui/cores-veiculo'
import { GraficoDeEvolucao } from '@/features/dashboard/grafico-de-evolucao'

/**
 * Veículos (6.6): lista e detalhe.
 *
 * As duas métricas do veículo vêm do domínio já decididas. `consumoMedio`
 * devolve `null` quando não há dois cheios com odômetro (5.3) e `custoPorKm`
 * devolve `null` sem dois odômetros no período (5.4) — a tela só testa `null`,
 * nunca reconta registros. E o consumo vem com o flag de aproximação acoplado ao
 * número, então não há caminho para exibi-lo sem o aviso.
 *
 * Criar, editar e arquivar veículo é de admin (3.1) e exige conexão (7.4).
 */

type PropsDaLista = {
  veiculos: readonly Veiculo[]
  abastecimentos: readonly Abastecimento[]
  papel: PapelUsuario
  aoAbrir: (id: string) => void
  aoCadastrar: () => void
}

export function ListaDeVeiculos({
  veiculos,
  abastecimentos,
  papel,
  aoAbrir,
  aoCadastrar,
}: PropsDaLista) {
  const [mostrarArquivados, setMostrarArquivados] = useState(false)
  const mes = mesDeHoje()

  const visiveis = veiculos.filter((veiculo) =>
    mostrarArquivados ? !veiculoEstaAtivo(veiculo) : veiculoEstaAtivo(veiculo),
  )

  // 6.6: a ação de cadastrar vive no cabeçalho da lista, e é de admin (3.1).
  // Ela não pode existir só no estado vazio: era esse o defeito, e ele deixava
  // o segundo veículo da casa sem caminho nenhum.
  const podeCadastrar = papel === 'admin'

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-baseline justify-between">
        <h2 className="text-sm font-medium">
          {mostrarArquivados ? 'Arquivados' : 'Veículos'}
        </h2>
        <div className="flex items-baseline gap-1">
          <Button
            variant="link"
            size="xs"
            onClick={() => setMostrarArquivados(!mostrarArquivados)}
          >
            {mostrarArquivados ? 'Ver ativos' : 'Ver arquivados'}
          </Button>
          {podeCadastrar && !mostrarArquivados && (
            <Button variant="outline" size="sm" onClick={aoCadastrar}>
              Novo veículo
            </Button>
          )}
        </div>
      </div>

      {visiveis.length === 0 && (
        <div className="flex flex-col items-center gap-4 py-8 text-center">
          <p className="text-sm text-muted-foreground">
            {mostrarArquivados ? 'Nenhum veículo arquivado.' : 'Nenhum veículo ainda.'}
          </p>
          {!mostrarArquivados && podeCadastrar && (
            <Button size="lg" className="h-11" onClick={aoCadastrar}>
              Cadastrar veículo
            </Button>
          )}
        </div>
      )}

      {visiveis.map((veiculo) => {
        const doVeiculo = abastecimentos.filter((linha) => linha.veiculo_id === veiculo.id)
        const consumo = consumoMedio(doVeiculo)

        return (
          <button
            key={veiculo.id}
            type="button"
            onClick={() => aoAbrir(veiculo.id)}
            className="flex items-stretch overflow-hidden rounded-lg border bg-card text-left"
          >
            <span
              aria-hidden
              className="w-1 shrink-0"
              style={{ backgroundColor: CORES_VEICULO[veiculo.cor].hex }}
            />
            <div className="flex flex-1 items-center justify-between px-3 py-3">
              <div>
                <p className="text-sm font-medium">{veiculo.apelido}</p>
                {consumo !== null && (
                  <p className="text-xs text-muted-foreground tabular-nums">
                    {formatarConsumo(consumo.valor)}
                    {consumo.aproximado && ' aprox.'}
                  </p>
                )}
              </div>
              <p className="text-sm font-semibold tabular-nums">
                {formatarMoeda(somarValores(noMes(doVeiculo, mes)))}
              </p>
            </div>
          </button>
        )
      })}
    </div>
  )
}

type PropsDoDetalhe = {
  veiculo: Veiculo
  abastecimentos: readonly Abastecimento[]
  papel: PapelUsuario
  mes: Mes
  aoVoltar: () => void
  aoEditar: () => void
  aoVerHistorico: () => void
}

export function DetalheDeVeiculo({
  veiculo,
  abastecimentos,
  papel,
  mes,
  aoVoltar,
  aoEditar,
  aoVerHistorico,
}: PropsDoDetalhe) {
  const doVeiculo = useMemo(
    () => abastecimentos.filter((linha) => linha.veiculo_id === veiculo.id),
    [abastecimentos, veiculo.id],
  )

  const [mexendo, setMexendo] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  const consumo = consumoMedio(doVeiculo)
  // Custo por km do histórico inteiro, não do mês: no detalhe do veículo o que
  // interessa é o custo de rodar aquele carro, e um mês só é amostra pequena.
  const custo = custoPorKm(doVeiculo)
  const ativo = veiculoEstaAtivo(veiculo)

  async function alternarArquivo() {
    setMexendo(true)
    setErro(null)
    try {
      const supabase = await cliente()
      const { error } = await supabase
        .from('veiculo')
        .update({ arquivado_em: ativo ? new Date().toISOString() : null })
        .eq('id', veiculo.id)
      if (error !== null) throw comoErro(error)
      await sincronizar()
    } catch (falha) {
      setErro(
        mensagemDoErro(
          falha,
          'Não foi possível. Arquivar veículo precisa de conexão (7.4).',
        ),
      )
    } finally {
      setMexendo(false)
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <Button variant="ghost" size="xs" className="self-start" onClick={aoVoltar}>
        ‹ Veículos
      </Button>

      <header className="flex items-center gap-3">
        <span
          aria-hidden
          className="h-10 w-1 rounded-full"
          style={{ backgroundColor: CORES_VEICULO[veiculo.cor].hex }}
        />
        <div>
          <h2 className="text-lg font-semibold tracking-tight">{veiculo.apelido}</h2>
          <p className="text-xs text-muted-foreground">
            {[veiculo.marca, veiculo.modelo, veiculo.ano, veiculo.placa]
              .filter((parte) => parte !== null)
              .join(' · ') || 'Sem detalhes cadastrados'}
            {!ativo && ' · arquivado'}
          </p>
        </div>
      </header>

      <section className="grid grid-cols-2 gap-3">
        <Metrica rotulo="Gasto do mês" valor={formatarMoeda(somarValores(noMes(doVeiculo, mes)))} />
        <Metrica rotulo="Gasto total" valor={formatarMoeda(somarValores(doVeiculo))} />

        {/* Só aparecem quando o domínio devolve valor. */}
        {consumo !== null && (
          <Metrica
            rotulo={consumo.aproximado ? 'Consumo médio (aprox.)' : 'Consumo médio'}
            valor={formatarConsumo(consumo.valor)}
            nota={
              consumo.aproximado
                ? 'Há abastecimento parcial no meio de algum intervalo, então os litros do intervalo são uma soma.'
                : undefined
            }
          />
        )}
        {custo !== null && (
          <Metrica rotulo="Custo por km" valor={formatarCustoPorKm(custo)} />
        )}
      </section>

      <GraficoDeEvolucao abastecimentos={doVeiculo} mesFinal={mes} />

      <Button variant="outline" size="lg" className="h-11" onClick={aoVerHistorico}>
        Ver histórico deste veículo
      </Button>

      {erro !== null && <p className="text-sm text-destructive">{erro}</p>}

      {/* 3.1: criar, editar e arquivar veículo é de admin. */}
      {papel === 'admin' ? (
        <div className="flex gap-2">
          <Button variant="outline" size="lg" className="h-11 flex-1" onClick={aoEditar}>
            Editar
          </Button>
          <Button
            variant={ativo ? 'destructive' : 'secondary'}
            size="lg"
            className="h-11"
            disabled={mexendo}
            onClick={() => void alternarArquivo()}
          >
            {ativo ? '📦 Arquivar' : 'Desarquivar'}
          </Button>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          Só um admin edita ou arquiva veículo.
        </p>
      )}
    </div>
  )
}

function Metrica({
  rotulo,
  valor,
  nota,
}: {
  rotulo: string
  valor: string
  nota?: string
}) {
  return (
    <div className="rounded-lg border bg-card p-3">
      <p className="text-xs text-muted-foreground">{rotulo}</p>
      <p className="mt-0.5 font-semibold tabular-nums">{valor}</p>
      {nota !== undefined && <p className="mt-1 text-xs text-muted-foreground">{nota}</p>}
    </div>
  )
}
