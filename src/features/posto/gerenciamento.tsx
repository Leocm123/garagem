import { useState } from 'react'

import { mensagemDoErro } from '@/dados/erro'
import {
  alternarArquivoDePosto,
  alterarPosto,
  criarPosto,
} from '@/features/posto/postos'
import {
  postoSemelhante,
  type BandeiraPosto,
  type Posto,
} from '@/dominio'
import { Button } from '@/ui/button'
import { Input } from '@/ui/input'
import { Label } from '@/ui/label'
import { Switch } from '@/ui/switch'

/**
 * Gerenciamento de postos da 6.8, dentro da aba Ajustes.
 *
 * É de admin pela 3.1, mas o gate que vale é a policy `posto_alterar` (13.1):
 * aqui a checagem de papel só evita mostrar botão que o banco recusaria.
 *
 * Arquivar, nunca excluir. A 4.4 é explícita em que o conserto de duplicata é
 * arquivar a errada, e não existe policy de delete em tabela nenhuma.
 */

const BANDEIRAS: { valor: BandeiraPosto; rotulo: string }[] = [
  { valor: 'shell', rotulo: 'Shell' },
  { valor: 'ipiranga', rotulo: 'Ipiranga' },
  { valor: 'petrobras', rotulo: 'Petrobras' },
  { valor: 'ale', rotulo: 'Ale' },
  { valor: 'branca', rotulo: 'Branca' },
  { valor: 'outra', rotulo: 'Outra' },
]

export function GerenciamentoDePostos({
  postos,
  casaId,
  ehAdmin,
}: {
  postos: readonly Posto[]
  casaId: string
  ehAdmin: boolean
}) {
  const [criando, setCriando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [mexendo, setMexendo] = useState<string | null>(null)

  const ativos = postos.filter((posto) => posto.arquivado_em === null)
  const arquivados = postos.filter((posto) => posto.arquivado_em !== null)

  async function comErro(id: string, acao: () => Promise<void>) {
    setMexendo(id)
    setErro(null)
    try {
      await acao()
    } catch (falha) {
      setErro(mensagemDoErro(falha, 'Não foi possível.'))
    } finally {
      setMexendo(null)
    }
  }

  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between">
        <h3 className="text-sm font-medium">Postos</h3>
        {ehAdmin && !criando && (
          <Button variant="outline" size="sm" onClick={() => setCriando(true)}>
            Novo posto
          </Button>
        )}
      </div>

      {criando && (
        <FormularioDePosto
          casaId={casaId}
          postos={postos}
          aoTerminar={() => setCriando(false)}
        />
      )}

      {ativos.length === 0 && !criando && (
        <p className="text-sm text-muted-foreground">
          Nenhum posto ainda. Eles também nascem pela opção "Outro" ao registrar
          um abastecimento.
        </p>
      )}

      {ativos.map((posto) => (
        <Linha
          key={posto.id}
          posto={posto}
          ehAdmin={ehAdmin}
          ocupado={mexendo === posto.id}
          aoFavoritar={() =>
            void comErro(posto.id, () =>
              alterarPosto(posto.id, { favorito: !posto.favorito }),
            )
          }
          aoArquivar={() =>
            void comErro(posto.id, () => alternarArquivoDePosto(posto))
          }
        />
      ))}

      {arquivados.length > 0 && (
        <>
          <p className="mt-2 text-xs text-muted-foreground">Arquivados</p>
          {arquivados.map((posto) => (
            <Linha
              key={posto.id}
              posto={posto}
              ehAdmin={ehAdmin}
              ocupado={mexendo === posto.id}
              aoArquivar={() =>
                void comErro(posto.id, () => alternarArquivoDePosto(posto))
              }
            />
          ))}
        </>
      )}

      {erro !== null && <p className="text-sm text-destructive">{erro}</p>}
    </section>
  )
}

function Linha({
  posto,
  ehAdmin,
  ocupado,
  aoFavoritar,
  aoArquivar,
}: {
  posto: Posto
  ehAdmin: boolean
  ocupado: boolean
  aoFavoritar?: () => void
  aoArquivar: () => void
}) {
  const ativo = posto.arquivado_em === null
  const bandeira = BANDEIRAS.find((item) => item.valor === posto.bandeira)

  return (
    <div className="flex items-center justify-between gap-2 rounded-lg border bg-card px-3 py-2.5">
      <div className="min-w-0">
        <p className="truncate text-sm font-medium">
          {posto.favorito && ativo && '★ '}
          {posto.apelido}
        </p>
        {bandeira !== undefined && (
          <p className="text-xs text-muted-foreground">{bandeira.rotulo}</p>
        )}
      </div>

      {ehAdmin && (
        <div className="flex shrink-0 gap-1">
          {ativo && aoFavoritar !== undefined && (
            <Button
              variant="ghost"
              size="xs"
              disabled={ocupado}
              onClick={aoFavoritar}
            >
              {posto.favorito ? 'Desfavoritar' : 'Favoritar'}
            </Button>
          )}
          <Button
            variant={ativo ? 'ghost' : 'secondary'}
            size="xs"
            disabled={ocupado}
            onClick={aoArquivar}
          >
            {ativo ? 'Arquivar' : 'Desarquivar'}
          </Button>
        </div>
      )}
    </div>
  )
}

/**
 * O formulário de posto, usado aqui e pela opção "Outro" da 5.9.
 *
 * O aviso de nome parecido vem de `postoSemelhante` (4.4), que devolve o posto
 * inteiro justamente para a pergunta poder nomeá-lo. Ele **avisa e não
 * bloqueia**: a 4.4 é explícita em que há opção de criar mesmo assim, porque
 * "Shell da Av Brasil" e "Shell da Av Brasil 2" são dois postos de verdade.
 */
export function FormularioDePosto({
  casaId,
  postos,
  favoritoInicial = false,
  aoTerminar,
  aoCriado,
}: {
  casaId: string
  postos: readonly Posto[]
  favoritoInicial?: boolean
  aoTerminar: () => void
  aoCriado?: (posto: Posto) => void
}) {
  const [apelido, setApelido] = useState('')
  const [bandeira, setBandeira] = useState<BandeiraPosto | null>(null)
  const [favorito, setFavorito] = useState(favoritoInicial)
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [insistindo, setInsistindo] = useState(false)

  const semelhante = postoSemelhante(apelido, postos)
  const precisaConfirmar = semelhante !== null && !insistindo

  async function salvar() {
    if (precisaConfirmar) return

    setSalvando(true)
    setErro(null)
    try {
      const posto = await criarPosto(casaId, {
        apelido: apelido.trim(),
        bandeira,
        favorito,
      })
      aoCriado?.(posto)
      aoTerminar()
    } catch (falha) {
      setErro(mensagemDoErro(falha, 'Não foi possível salvar.'))
    } finally {
      setSalvando(false)
    }
  }

  return (
    <form
      className="flex flex-col gap-3 rounded-lg border bg-card p-3"
      onSubmit={(evento) => {
        evento.preventDefault()
        void salvar()
      }}
    >
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="posto-apelido">Nome do posto</Label>
        <Input
          id="posto-apelido"
          autoFocus
          maxLength={50}
          placeholder="Shell da Av Brasil"
          value={apelido}
          onChange={(evento) => {
            setApelido(evento.target.value)
            setInsistindo(false)
          }}
          className="h-11"
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="posto-bandeira">Bandeira</Label>
        <select
          id="posto-bandeira"
          value={bandeira ?? ''}
          onChange={(evento) =>
            setBandeira((evento.target.value || null) as BandeiraPosto | null)
          }
          className="h-11 rounded-lg border border-input bg-transparent px-2.5 text-sm"
        >
          <option value="">Sem bandeira</option>
          {BANDEIRAS.map((item) => (
            <option key={item.valor} value={item.valor}>
              {item.rotulo}
            </option>
          ))}
        </select>
      </div>

      <div className="flex items-center justify-between">
        <Label htmlFor="posto-favorito">Favorito</Label>
        <Switch id="posto-favorito" checked={favorito} onCheckedChange={setFavorito} />
      </div>

      {/* 4.4: avisa, nomeia o parecido, e deixa criar mesmo assim. */}
      {precisaConfirmar && (
        <div className="flex flex-col gap-2 rounded-lg bg-muted p-2.5">
          <p className="text-xs">
            Já existe um posto com nome parecido: {semelhante.apelido}. Usar esse?
          </p>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" type="button" onClick={aoTerminar}>
              Usar {semelhante.apelido}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              type="button"
              onClick={() => setInsistindo(true)}
            >
              Criar mesmo assim
            </Button>
          </div>
        </div>
      )}

      {erro !== null && <p className="text-sm text-destructive">{erro}</p>}

      <div className="flex gap-2">
        <Button
          type="submit"
          size="lg"
          className="h-11 flex-1"
          disabled={salvando || apelido.trim() === '' || precisaConfirmar}
        >
          {salvando ? 'Salvando…' : 'Salvar posto'}
        </Button>
        <Button variant="ghost" size="lg" className="h-11" type="button" onClick={aoTerminar}>
          Cancelar
        </Button>
      </div>
    </form>
  )
}
