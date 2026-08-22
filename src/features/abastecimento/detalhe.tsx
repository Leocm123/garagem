import { useState } from 'react'

import { mensagemDoErro } from '@/dados/erro'
import { apagarAbastecimento, type ContextoDeEscrita } from '@/dados/sync'
import {
  formatarDataLonga,
  formatarLitros,
  formatarMoeda,
  formatarOdometro,
  formatarPrecoLitro,
  podeAlterarAbastecimento,
  type Abastecimento,
  type PapelUsuario,
  type Posto,
  type Usuario,
  type Veiculo,
} from '@/dominio'
import { Button } from '@/ui/button'
import { CORES_VEICULO } from '@/ui/cores-veiculo'

/**
 * O detalhe de um abastecimento (6.7), com editar e excluir.
 *
 * A permissão é a da 5.7 — autor ou admin — e quem responde é
 * `podeAlterarAbastecimento`, do domínio. A fronteira de verdade é a policy
 * `alterar` (13.5); o que a tela faz é não oferecer botão que o banco vai
 * recusar.
 *
 * A exclusão pede confirmação porque a 8.6 não abre exceção: nenhuma ação
 * destrutiva sem confirmação. E ela leva ícone e texto além da cor, porque a 8.2
 * proíbe cor como único portador da mensagem.
 */

type Props = {
  registro: Abastecimento
  veiculo: Veiculo | undefined
  posto: Posto | undefined
  usuarios: readonly Usuario[]
  usuario: { id: string; papel: PapelUsuario }
  contexto: ContextoDeEscrita
  pendente: boolean
  aoEditar: () => void
  aoExcluir: () => void
}

export function DetalheDeAbastecimento({
  registro,
  veiculo,
  posto,
  usuarios,
  usuario,
  contexto,
  pendente,
  aoEditar,
  aoExcluir,
}: Props) {
  const [confirmando, setConfirmando] = useState(false)
  const [excluindo, setExcluindo] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  const podeAlterar = podeAlterarAbastecimento(registro, usuario)
  const nomeDe = (id: string) =>
    usuarios.find((item) => item.id === id)?.nome ?? 'quem saiu da casa'

  async function excluir() {
    setExcluindo(true)
    try {
      await apagarAbastecimento(registro.id, contexto)
      aoExcluir()
    } catch (falha) {
      setErro(mensagemDoErro(falha, 'Não foi possível excluir.'))
    } finally {
      setExcluindo(false)
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <header className="flex items-center gap-2">
        <span
          aria-hidden
          className="size-3 rounded-full"
          style={{
            backgroundColor:
              veiculo === undefined ? 'transparent' : CORES_VEICULO[veiculo.cor].hex,
          }}
        />
        <div>
          <p className="font-medium">{veiculo?.apelido ?? 'Veículo'}</p>
          <p className="text-xs text-muted-foreground tabular-nums">
            {formatarDataLonga(registro.data)}
          </p>
        </div>
      </header>

      <p className="text-3xl font-semibold tracking-tight tabular-nums">
        {formatarMoeda(registro.valor_total)}
      </p>

      <dl className="flex flex-col gap-1 text-sm">
        {registro.litros !== null && (
          <Linha rotulo="Litros" valor={formatarLitros(registro.litros)} />
        )}
        {registro.preco_litro !== null && (
          <Linha rotulo="Preço por litro" valor={formatarPrecoLitro(registro.preco_litro)} />
        )}
        {registro.odometro !== null && (
          <Linha rotulo="Odômetro" valor={formatarOdometro(registro.odometro)} />
        )}
        <Linha rotulo="Tanque cheio" valor={registro.tanque_cheio ? 'sim' : 'não'} />
        {registro.combustivel !== null && (
          <Linha rotulo="Combustível" valor={registro.combustivel} />
        )}
        {posto !== undefined && <Linha rotulo="Posto" valor={posto.apelido} />}
        <Linha rotulo="Quem pagou" valor={nomeDe(registro.pagante_id)} />
        <Linha rotulo="Quem registrou" valor={nomeDe(registro.registrado_por_id)} />
        {registro.observacao !== null && (
          <Linha rotulo="Observação" valor={registro.observacao} />
        )}
        {pendente && <Linha rotulo="Sincronização" valor="ainda não enviado" />}
      </dl>

      {erro !== null && <p className="text-sm text-destructive">{erro}</p>}

      {podeAlterar ? (
        confirmando ? (
          <div className="flex flex-col gap-3 rounded-lg bg-muted p-3">
            <p className="text-sm">
              Excluir este abastecimento? Ele sai do histórico e dos totais.
            </p>
            <div className="flex gap-2">
              <Button
                variant="ghost"
                size="lg"
                className="h-11 flex-1"
                onClick={() => setConfirmando(false)}
              >
                Manter
              </Button>
              <Button
                variant="destructive"
                size="lg"
                className="h-11 flex-1"
                disabled={excluindo}
                onClick={() => void excluir()}
              >
                🗑 Excluir
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex gap-2">
            <Button variant="outline" size="lg" className="h-11 flex-1" onClick={aoEditar}>
              Editar
            </Button>
            <Button
              variant="destructive"
              size="lg"
              className="h-11"
              onClick={() => setConfirmando(true)}
            >
              🗑 Excluir
            </Button>
          </div>
        )
      ) : (
        <p className="text-sm text-muted-foreground">
          Só quem registrou, ou um admin, pode editar este abastecimento.
        </p>
      )}
    </div>
  )
}

function Linha({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b py-1.5 last:border-0">
      <dt className="text-muted-foreground">{rotulo}</dt>
      <dd className="text-right tabular-nums first-letter:capitalize">{valor}</dd>
    </div>
  )
}
