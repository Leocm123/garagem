import { useState } from 'react'

import { cliente } from '@/dados/cliente'
import { comoErro, mensagemDoErro } from '@/dados/erro'
import { sincronizar } from '@/dados/sync'
import {
  anoMaximoDeVeiculo,
  ANO_MINIMO_DE_VEICULO,
  coresLivres,
  esquemaCombustivel,
  esquemaEntradaDeVeiculo,
  veiculoComAMesmaCor,
  type Combustivel,
  type CorVeiculo,
  type EntradaDeVeiculo,
  type TipoVeiculo,
  type Veiculo,
} from '@/dominio'
import { Button } from '@/ui/button'
import { CORES_VEICULO, CORES_VEICULO_LISTA } from '@/ui/cores-veiculo'
import { Input } from '@/ui/input'
import { Label } from '@/ui/label'
import { cn } from '@/ui/utils'

/**
 * Cadastro de veículo (6.3, 6.6), no mínimo que o formulário de abastecimento
 * precisa para funcionar.
 *
 * **Escreve direto no Supabase, sem passar pelo outbox.** A 7.4 é explícita:
 * criar e editar veículo exige conexão. É operação rara, e exigir conexão
 * elimina uma classe inteira de conflito — dois aparelhos offline criando o
 * mesmo veículo, com apelidos que colidem no índice único da 4.3. Depois da
 * escrita, o `sincronizar` traz a linha para o Dexie e a interface reage.
 */

type Props = {
  casaId: string
  veiculos: readonly Veiculo[]
  aoCriar: () => void
  aoCancelar?: () => void
  /** Presente quando é edição (6.6). Ausente quando é cadastro novo (6.3). */
  emEdicao?: Veiculo
}

const COMBUSTIVEIS = esquemaCombustivel.options

export function FormularioDeVeiculo({
  casaId,
  veiculos,
  aoCriar,
  aoCancelar,
  emEdicao,
}: Props) {
  const livres = coresLivres(veiculos, emEdicao?.id)
  const [apelido, setApelido] = useState(emEdicao?.apelido ?? '')
  const [tipo, setTipo] = useState<TipoVeiculo>(emEdicao?.tipo ?? 'carro')
  const [cor, setCor] = useState<CorVeiculo>(emEdicao?.cor ?? livres[0] ?? 'azul')
  const [aceitos, setAceitos] = useState<Combustivel[]>(
    emEdicao?.combustiveis_aceitos ?? ['gasolina'],
  )
  const [padrao, setPadrao] = useState<Combustivel>(
    emEdicao?.combustivel_padrao ?? 'gasolina',
  )
  const [marca, setMarca] = useState(emEdicao?.marca ?? '')
  const [modelo, setModelo] = useState(emEdicao?.modelo ?? '')
  const [ano, setAno] = useState(emEdicao?.ano === null || emEdicao === undefined ? '' : String(emEdicao.ano))
  const [placa, setPlaca] = useState(emEdicao?.placa ?? '')
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  // 4.3: a cor deveria ser única entre os ativos, mas a regra tem exceção
  // quando as oito estão em uso. Por isso isto é aviso, e não bloqueio, e por
  // isso não existe constraint no banco.
  const conflitoDeCor = veiculoComAMesmaCor(cor, veiculos, emEdicao?.id)

  function alternarCombustivel(tipo: Combustivel) {
    const proximos = aceitos.includes(tipo)
      ? aceitos.filter((item) => item !== tipo)
      : [...aceitos, tipo]

    setAceitos(proximos)
    // O padrão tem que continuar entre os aceitos (4.3, 5.2).
    if (!proximos.includes(padrao) && proximos[0] !== undefined) setPadrao(proximos[0])
  }

  async function salvar() {
    const candidato = esquemaEntradaDeVeiculo.safeParse({
      apelido,
      tipo,
      cor,
      combustiveis_aceitos: aceitos,
      combustivel_padrao: padrao,
      marca: marca || null,
      modelo: modelo || null,
      ano: ano === '' ? null : Number(ano),
      placa: placa || null,
    } satisfies Record<keyof EntradaDeVeiculo, unknown>)

    if (!candidato.success) {
      setErro(candidato.error.issues[0]?.message ?? 'Dados inválidos.')
      return
    }

    setSalvando(true)
    setErro(null)
    try {
      // Escrita direta, sem outbox: a 7.4 exige conexão para veículo. `casa_id`
      // não vai no update — é imutável, e mandar de novo só pediria recusa.
      const supabase = await cliente()
      const { error } =
        emEdicao === undefined
          ? await supabase.from('veiculo').insert({ ...candidato.data, casa_id: casaId })
          : await supabase.from('veiculo').update(candidato.data).eq('id', emEdicao.id)
      if (error !== null) throw comoErro(error)

      await sincronizar()
      aoCriar()
    } catch (falha) {
      setErro(
        mensagemDoErro(
          falha,
          'Não foi possível salvar. Cadastro de veículo precisa de conexão (7.4).',
        ),
      )
    } finally {
      setSalvando(false)
    }
  }

  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(evento) => {
        evento.preventDefault()
        void salvar()
      }}
    >
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="apelido">Apelido</Label>
        <Input
          id="apelido"
          autoFocus
          maxLength={30}
          placeholder="Civic do pai"
          value={apelido}
          onChange={(evento) => setApelido(evento.target.value)}
          className="h-11"
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <Label>Tipo</Label>
        <div className="flex gap-2">
          {(['carro', 'moto'] as const).map((opcao) => (
            <button
              key={opcao}
              type="button"
              onClick={() => setTipo(opcao)}
              aria-pressed={tipo === opcao}
              className={cn(
                'h-11 flex-1 rounded-lg border text-sm capitalize',
                tipo === opcao
                  ? 'border-foreground/40 bg-muted font-medium'
                  : 'border-border text-muted-foreground',
              )}
            >
              {opcao}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label>Cor</Label>
        <div className="flex flex-wrap gap-2">
          {CORES_VEICULO_LISTA.map((opcao) => (
            <button
              key={opcao}
              type="button"
              onClick={() => setCor(opcao)}
              aria-pressed={cor === opcao}
              aria-label={CORES_VEICULO[opcao].rotulo}
              className={cn(
                'size-11 rounded-full border-2',
                cor === opcao ? 'border-foreground' : 'border-transparent',
              )}
            >
              <span
                aria-hidden
                className="mx-auto block size-6 rounded-full"
                style={{ backgroundColor: CORES_VEICULO[opcao].hex }}
              />
            </button>
          ))}
        </div>
        {conflitoDeCor !== null && (
          <p className="text-sm text-muted-foreground">
            Essa cor já é do {conflitoDeCor.apelido}. Dá para usar mesmo assim, mas fica
            mais difícil distinguir os dois na lista.
          </p>
        )}
      </div>

      <div className="flex flex-col gap-1.5">
        <Label>Combustíveis aceitos</Label>
        <div className="grid grid-cols-2 gap-2">
          {COMBUSTIVEIS.map((opcao) => (
            <button
              key={opcao}
              type="button"
              onClick={() => alternarCombustivel(opcao)}
              aria-pressed={aceitos.includes(opcao)}
              className={cn(
                'h-11 rounded-lg border text-sm capitalize',
                aceitos.includes(opcao)
                  ? 'border-foreground/40 bg-muted font-medium'
                  : 'border-border text-muted-foreground',
              )}
            >
              {opcao}
            </button>
          ))}
        </div>
      </div>

      {aceitos.length > 1 && (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="padrao">Combustível padrão</Label>
          <select
            id="padrao"
            value={padrao}
            onChange={(evento) => setPadrao(evento.target.value as Combustivel)}
            className="h-11 rounded-lg border border-input bg-transparent px-2.5 text-sm capitalize"
          >
            {aceitos.map((opcao) => (
              <option key={opcao} value={opcao}>
                {opcao}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="marca">Marca</Label>
          <Input
            id="marca"
            maxLength={40}
            value={marca}
            onChange={(evento) => setMarca(evento.target.value)}
            className="h-11"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="modelo">Modelo</Label>
          <Input
            id="modelo"
            maxLength={40}
            value={modelo}
            onChange={(evento) => setModelo(evento.target.value)}
            className="h-11"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="ano">Ano</Label>
          <Input
            id="ano"
            inputMode="numeric"
            // O teto exato da 4.3 é do schema Zod, que é a única fronteira desta
            // regra (13.5). O `max` aqui é conveniência do teclado, não validação.
            min={ANO_MINIMO_DE_VEICULO}
            max={anoMaximoDeVeiculo()}
            value={ano}
            onChange={(evento) => setAno(evento.target.value.replace(/\D/g, '').slice(0, 4))}
            className="h-11 tabular-nums"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="placa">Placa</Label>
          <Input
            id="placa"
            maxLength={8}
            value={placa}
            onChange={(evento) => setPlaca(evento.target.value.toUpperCase())}
            className="h-11 tabular-nums"
          />
        </div>
      </div>

      {erro !== null && <p className="text-sm text-destructive">{erro}</p>}

      <div className="flex gap-2">
        {aoCancelar !== undefined && (
          <Button type="button" variant="ghost" size="lg" onClick={aoCancelar} className="h-11">
            Cancelar
          </Button>
        )}
        <Button type="submit" size="lg" disabled={salvando} className="h-11 flex-1">
          {emEdicao === undefined ? 'Salvar veículo' : 'Salvar alterações'}
        </Button>
      </div>
    </form>
  )
}
