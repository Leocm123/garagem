import { useEffect, useMemo, useState } from 'react'

import { mensagemDoErro } from '@/dados/erro'
import {
  salvarEdicaoDeAbastecimento,
  salvarNovoAbastecimento,
  type ContextoDeEscrita,
} from '@/dados/sync'
import {
  avisoDeOdometro,
  derivar,
  esquemaEntradaDeAbastecimento,
  formatarMoeda,
  formatarOdometro,
  formatarPrecoLitro,
  hojeEmSaoPaulo,
  LIMITES_DE_ABASTECIMENTO,
  odometroAnterior,
  precisaEscolherCombustivel,
  type Abastecimento,
  type Combustivel,
  type EntradaDeAbastecimento,
  type Posto,
  type Usuario,
  type Veiculo,
} from '@/dominio'
import { Button } from '@/ui/button'
import { CORES_VEICULO } from '@/ui/cores-veiculo'
import { Input } from '@/ui/input'
import { Label } from '@/ui/label'
import { aplicarMascara, escreverMascara } from '@/ui/mascara'
import { Switch } from '@/ui/switch'
import { cn } from '@/ui/utils'
import {
  entradaDoRegistro,
  valoresIniciais,
} from '@/features/abastecimento/valores-iniciais'
import { FormularioDePosto } from '@/features/posto/gerenciamento'

/**
 * Valor sentinela da opção "Outro" no seletor de posto. Não é um `id`, e por
 * isso não colide com nenhum: `posto_id` é uuid.
 */
const OUTRO = 'outro'

/**
 * O formulário de novo abastecimento (6.5).
 *
 * O requisito que manda em todas as decisões aqui: **abrir, digitar o valor,
 * salvar**. Três toques. Tudo que não for isso fica atrás de "Mais detalhes", e
 * nada que fique visível pode exigir decisão.
 *
 * O que a seção 6.5 fixa e este componente obedece:
 *
 * - seção obrigatória sempre visível, com veículo, valor e data
 * - cinco campos opcionais recolhidos
 * - combustível só aparece em veículo flex (5.2)
 * - odômetro avisa, nunca bloqueia (5.5)
 * - foco automático e teclado numérico no valor
 */

type Props = {
  contexto: ContextoDeEscrita
  veiculos: readonly Veiculo[]
  postos: readonly Posto[]
  usuarios: readonly Usuario[]
  ultimoVeiculoId: string | null
  /** Registros do veículo escolhido, para o aviso de odômetro da 5.5. */
  registrosDoVeiculo: readonly Abastecimento[]
  /**
   * Avisa qual veículo está escolhido. Quem consulta o Dexie é a tela (13.3), e
   * o aviso de odômetro da 5.5 precisa dos registros do veículo certo, que só
   * este componente sabe qual é.
   */
  aoEscolherVeiculo: (veiculoId: string) => void
  aoSalvar: () => void
  aoCancelar: () => void
  /**
   * Presente quando é edição (5.7), ausente quando é registro novo. Em edição, o
   * odômetro anterior ignora o próprio registro: ele não pode ser referência de
   * si mesmo.
   */
  emEdicao?: Abastecimento
}

export function FormularioDeAbastecimento({
  contexto,
  veiculos,
  postos,
  usuarios,
  ultimoVeiculoId,
  registrosDoVeiculo,
  aoEscolherVeiculo,
  aoSalvar,
  aoCancelar,
  emEdicao,
}: Props) {
  const iniciais = useMemo(
    () =>
      emEdicao !== undefined
        ? entradaDoRegistro(emEdicao)
        : valoresIniciais({
            usuarioId: contexto.usuario_id,
            ultimoVeiculoId,
            veiculosAtivos: veiculos,
          }),
    [emEdicao, contexto.usuario_id, ultimoVeiculoId, veiculos],
  )

  const [entrada, setEntrada] = useState<EntradaDeAbastecimento | null>(iniciais)

  // O veículo de abertura também precisa chegar na consulta do pai, senão o
  // aviso de odômetro só apareceria depois de trocar de veículo à mão.
  useEffect(() => {
    if (iniciais !== null) aoEscolherVeiculo(iniciais.veiculo_id)
  }, [iniciais, aoEscolherVeiculo])

  const [valor, setValor] = useState<number | null>(emEdicao?.valor_total ?? null)
  // Em edição os opcionais já vêm preenchidos, então esconder tudo atrás de
  // "Mais detalhes" faria a pessoa procurar o que ela mesma digitou.
  const [detalhes, setDetalhes] = useState(emEdicao !== undefined)
  const [avisoAceito, setAvisoAceito] = useState(false)
  const [salvando, setSalvando] = useState(false)
  // A opção "Outro" da 5.9, que é o único caminho de criação de posto que um
  // membro tem (3.2). Sem ela o seletor de posto é interface morta em casa
  // nova, e foi o que aconteceu até a 1.8.
  const [criandoPosto, setCriandoPosto] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  if (entrada === null) {
    return (
      <p className="p-4 text-sm text-muted-foreground">
        Cadastre um veículo antes de registrar abastecimento.
      </p>
    )
  }

  const veiculo = veiculos.find((item) => item.id === entrada.veiculo_id)
  const alterar = (mudanca: Partial<EntradaDeAbastecimento>) => {
    setEntrada({ ...entrada, ...mudanca })
    setAvisoAceito(false)
  }

  // A derivação da 5.1 roda a cada tecla, para o aviso de inconsistência
  // aparecer enquanto ainda dá para corrigir, e não depois de salvar.
  const derivada = derivar({
    valor_total: valor ?? 1,
    litros: entrada.litros,
    preco_litro: entrada.preco_litro,
  })

  const anterior = odometroAnterior(registrosDoVeiculo, entrada.data, emEdicao?.id)
  const aviso = avisoDeOdometro(entrada.odometro, anterior)
  const precisaConfirmarAviso = aviso !== null && !avisoAceito

  async function salvar() {
    if (valor === null || valor < LIMITES_DE_ABASTECIMENTO.valor_total.minimo) {
      setErro('Informe o valor.')
      return
    }
    if (precisaConfirmarAviso) return

    const candidata = esquemaEntradaDeAbastecimento.safeParse({
      ...entrada,
      valor_total: valor,
      litros: derivada.litros,
      preco_litro: derivada.preco_litro,
    })

    if (!candidata.success) {
      setErro(candidata.error.issues[0]?.message ?? 'Registro inválido.')
      return
    }

    setSalvando(true)
    try {
      if (emEdicao === undefined) {
        await salvarNovoAbastecimento(candidata.data, contexto)
      } else {
        await salvarEdicaoDeAbastecimento(emEdicao.id, candidata.data, contexto)
      }
      aoSalvar()
    } catch (falha) {
      setErro(mensagemDoErro(falha, 'Não foi possível salvar.'))
    } finally {
      setSalvando(false)
    }
  }

  return (
    <form
      className="flex flex-col gap-6"
      onSubmit={(evento) => {
        evento.preventDefault()
        void salvar()
      }}
    >
      {/* Obrigatório: veículo, valor, data. Nada mais. */}
      <fieldset className="flex flex-col gap-4">
        <div className="flex gap-2 overflow-x-auto pb-1">
          {veiculos.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                alterar({ veiculo_id: item.id, combustivel: item.combustivel_padrao })
                aoEscolherVeiculo(item.id)
              }}
              aria-pressed={item.id === entrada.veiculo_id}
              className={cn(
                'flex h-11 shrink-0 items-center gap-2 rounded-full border px-4 text-sm transition-colors',
                item.id === entrada.veiculo_id
                  ? 'border-foreground/40 bg-muted font-medium'
                  : 'border-border text-muted-foreground',
              )}
            >
              <span
                aria-hidden
                className="size-2 rounded-full"
                style={{ backgroundColor: CORES_VEICULO[item.cor].hex }}
              />
              {item.apelido}
            </button>
          ))}
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="valor">Valor</Label>
          <Input
            id="valor"
            // O teclado numérico e o foco automático da 6.5. `decimal` em vez de
            // `numeric` porque em iOS é o que traz o teclado com a vírgula.
            inputMode="decimal"
            autoFocus
            value={escreverMascara(valor, 2)}
            placeholder="0,00"
            onChange={(evento) =>
              setValor(
                aplicarMascara(
                  evento.target.value,
                  valor,
                  LIMITES_DE_ABASTECIMENTO.valor_total.maximo,
                ),
              )
            }
            className="h-14 text-2xl font-semibold tabular-nums"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="data">Data</Label>
          <Input
            id="data"
            type="date"
            value={entrada.data}
            // Data futura é bloqueada (5.6), e o `max` faz o próprio seletor do
            // sistema não oferecer o dia de amanhã.
            max={hojeEmSaoPaulo()}
            onChange={(evento) => alterar({ data: evento.target.value })}
            className="h-11 tabular-nums"
          />
        </div>
      </fieldset>

      <Button type="button" variant="ghost" size="sm" onClick={() => setDetalhes(!detalhes)}>
        {detalhes ? 'Menos detalhes' : 'Mais detalhes'}
      </Button>

      {detalhes && (
        <fieldset className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="litros">Litros</Label>
              <Input
                id="litros"
                inputMode="decimal"
                placeholder="0,000"
                value={escreverMascara(entrada.litros, 3)}
                onChange={(evento) =>
                  alterar({
                    litros: aplicarMascara(
                      evento.target.value,
                      entrada.litros,
                      LIMITES_DE_ABASTECIMENTO.litros.maximo,
                    ),
                  })
                }
                className="h-11 tabular-nums"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="odometro">Odômetro</Label>
              <Input
                id="odometro"
                inputMode="numeric"
                placeholder="0"
                value={escreverMascara(entrada.odometro, 0)}
                onChange={(evento) =>
                  alterar({
                    odometro: aplicarMascara(
                      evento.target.value,
                      entrada.odometro,
                      LIMITES_DE_ABASTECIMENTO.odometro.maximo,
                    ),
                  })
                }
                className="h-11 tabular-nums"
              />
            </div>
          </div>

          <div className="flex h-11 items-center justify-between">
            <Label htmlFor="cheio">Enchi o tanque</Label>
            <Switch
              id="cheio"
              checked={entrada.tanque_cheio}
              onCheckedChange={(marcado) => alterar({ tanque_cheio: marcado })}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="posto">Posto</Label>
            <select
              id="posto"
              value={criandoPosto ? OUTRO : entrada.posto_id ?? ''}
              onChange={(evento) => {
                if (evento.target.value === OUTRO) {
                  setCriandoPosto(true)
                  return
                }
                setCriandoPosto(false)
                alterar({ posto_id: evento.target.value || null })
              }}
              className="h-11 rounded-lg border border-input bg-transparent px-2.5 text-sm"
            >
              <option value="">Sem posto</option>
              {postos.map((posto) => (
                <option key={posto.id} value={posto.id}>
                  {posto.favorito ? `★ ${posto.apelido}` : posto.apelido}
                </option>
              ))}
              {/* 5.9 e 3.2: qualquer membro cria posto novo daqui. */}
              <option value={OUTRO}>Outro…</option>
            </select>

            {criandoPosto && (
              <FormularioDePosto
                casaId={contexto.casa_id}
                postos={postos}
                aoTerminar={() => setCriandoPosto(false)}
                aoCriado={(posto) => alterar({ posto_id: posto.id })}
              />
            )}
          </div>

          {/* 5.2: o campo só existe para veículo com dois ou mais combustíveis. */}
          {veiculo !== undefined && precisaEscolherCombustivel(veiculo) && (
            <div className="flex flex-col gap-1.5">
              <Label>Combustível</Label>
              <div className="flex gap-2">
                {veiculo.combustiveis_aceitos.map((tipo) => (
                  <button
                    key={tipo}
                    type="button"
                    onClick={() => alterar({ combustivel: tipo as Combustivel })}
                    aria-pressed={entrada.combustivel === tipo}
                    className={cn(
                      'h-11 flex-1 rounded-lg border text-sm capitalize',
                      entrada.combustivel === tipo
                        ? 'border-foreground/40 bg-muted font-medium'
                        : 'border-border text-muted-foreground',
                    )}
                  >
                    {tipo}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="pagante">Quem pagou</Label>
            <select
              id="pagante"
              value={entrada.pagante_id}
              onChange={(evento) => alterar({ pagante_id: evento.target.value })}
              className="h-11 rounded-lg border border-input bg-transparent px-2.5 text-sm"
            >
              {usuarios.map((usuario) => (
                <option key={usuario.id} value={usuario.id}>
                  {usuario.nome}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="observacao">Observação</Label>
            <Input
              id="observacao"
              value={entrada.observacao ?? ''}
              maxLength={280}
              onChange={(evento) => alterar({ observacao: evento.target.value || null })}
              className="h-11"
            />
          </div>
        </fieldset>
      )}

      {/* 5.1.3: aviso de inconsistência, com valor e litros tendo prioridade. */}
      {derivada.inconsistencia !== null && (
        <p className="rounded-lg bg-muted p-3 text-sm text-muted-foreground">
          O preço digitado ({formatarPrecoLitro(derivada.inconsistencia.preco_litro_informado)})
          não fecha com o valor e os litros. Vai ser gravado{' '}
          {formatarPrecoLitro(derivada.inconsistencia.preco_litro_derivado)}.
        </p>
      )}

      {/* 5.5: aviso não bloqueante, com as duas saídas que a regra exige. */}
      {aviso !== null && (
        <div className="flex flex-col gap-3 rounded-lg bg-muted p-3 text-sm">
          <p>
            {aviso.tipo === 'regressivo'
              ? `Esse valor é menor que o último registrado (${formatarOdometro(aviso.anterior)}). Confere?`
              : `São ${formatarOdometro(aviso.diferenca)} desde o último registro (${formatarOdometro(aviso.anterior)}). Confere?`}
          </p>
          {precisaConfirmarAviso && (
            <div className="flex gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setDetalhes(true)}>
                Corrigir
              </Button>
              <Button type="button" variant="secondary" size="sm" onClick={() => setAvisoAceito(true)}>
                Salvar assim mesmo
              </Button>
            </div>
          )}
        </div>
      )}

      {erro !== null && <p className="text-sm text-destructive">{erro}</p>}

      {/* 8.6: ação primária na metade de baixo, alcançável com o polegar. */}
      <div className="flex gap-2">
        <Button type="button" variant="ghost" size="lg" onClick={aoCancelar} className="h-11">
          Cancelar
        </Button>
        <Button
          type="submit"
          size="lg"
          disabled={salvando || precisaConfirmarAviso}
          className="h-11 flex-1"
        >
          {valor === null ? 'Salvar' : `Salvar ${formatarMoeda(valor)}`}
        </Button>
      </div>
    </form>
  )
}
