import { useState } from 'react'

import { entrarComGoogle, criarCasa, sair } from '@/dados/auth'
import {
  useAbastecimentosDoVeiculo,
  useAbastecimentosRecentes,
  useIdsPendentes,
  usePostosOrdenados,
  useTodosOsVeiculos,
  useUltimoVeiculoDoUsuario,
  useUsuariosAtivos,
  useVeiculosAtivos,
} from '@/dados/consultas'
import { sincronizar } from '@/dados/sync'
import { ProvedorDeSessao } from '@/app/sessao'
import { useSessao } from '@/app/contexto-de-sessao'
import { FormularioDeAbastecimento } from '@/features/abastecimento/formulario'
import { FormularioDeVeiculo } from '@/features/veiculo/formulario'
import { formatarDataCurta, formatarMoeda, type Usuario } from '@/dominio'
import { Button } from '@/ui/button'
import { CORES_VEICULO } from '@/ui/cores-veiculo'
import { Input } from '@/ui/input'
import { Label } from '@/ui/label'
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from '@/ui/sheet'

/**
 * A casca do app da fase 3.
 *
 * O que existe aqui: login (6.2), onboarding (6.3), cadastro de veículo e o
 * botão `(+)` com o formulário de abastecimento (6.5). O Início de verdade
 * (6.4), o Histórico (6.7) e a tab bar completa (6.1) são da fase 4 — o que
 * aparece abaixo do botão é a lista mínima que prova que o registro entrou e
 * saiu da base local.
 */
export default function App() {
  return (
    <ProvedorDeSessao>
      <Roteador />
    </ProvedorDeSessao>
  )
}

function Roteador() {
  const sessao = useSessao()

  switch (sessao.fase) {
    case 'carregando':
      return <Aviso texto="Carregando." />
    case 'sem-sessao':
      return <Login />
    case 'primeiro-sync':
      return (
        <Aviso texto="Buscando sua casa. Na primeira vez o app precisa de conexão." />
      )
    case 'sem-casa':
      return <Onboarding />
    case 'pronta':
      return <Inicio usuario={sessao.usuario} />
  }
}

function Moldura({ children }: { children: React.ReactNode }) {
  return <main className="mx-auto flex min-h-dvh max-w-md flex-col p-6">{children}</main>
}

function Aviso({ texto }: { texto: string }) {
  return (
    <Moldura>
      <p className="mt-24 text-center text-sm text-muted-foreground">{texto}</p>
    </Moldura>
  )
}

/** 6.2: tela única, nome do app e um botão. */
function Login() {
  const [erro, setErro] = useState<string | null>(null)

  return (
    <Moldura>
      <div className="mt-32 flex flex-col gap-6">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Garagem</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            O abastecimento da casa, sem grupo de WhatsApp.
          </p>
        </div>
        <Button
          size="lg"
          className="h-11"
          onClick={() => {
            void entrarComGoogle().catch((falha: unknown) =>
              setErro(falha instanceof Error ? falha.message : 'Não deu para entrar.'),
            )
          }}
        >
          Entrar com Google
        </Button>
        {erro !== null && <p className="text-sm text-destructive">{erro}</p>}
      </div>
    </Moldura>
  )
}

/**
 * 6.3: só para quem não tem casa. Criar casa, cadastrar o primeiro veículo.
 *
 * A opção "tenho um convite" da 6.3 depende do link com token (5.10) e entra
 * junto com a tela de membros, na fase 5.
 */
function Onboarding() {
  const [nome, setNome] = useState('')
  const [criando, setCriando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  async function criar() {
    setCriando(true)
    setErro(null)
    try {
      await criarCasa(nome.trim())
      // A linha de `usuario` nasce dentro da função (13.4); é o sync que a traz.
      await sincronizar()
    } catch (falha) {
      setErro(falha instanceof Error ? falha.message : 'Não foi possível criar a casa.')
    } finally {
      setCriando(false)
    }
  }

  return (
    <Moldura>
      <div className="mt-24 flex flex-col gap-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Criar uma casa</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            É o espaço que a família compartilha. Você fica como administrador.
          </p>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="casa">Nome da casa</Label>
          <Input
            id="casa"
            autoFocus
            maxLength={60}
            placeholder="Casa dos Moreno"
            value={nome}
            onChange={(evento) => setNome(evento.target.value)}
            className="h-11"
          />
        </div>
        {erro !== null && <p className="text-sm text-destructive">{erro}</p>}
        <Button
          size="lg"
          className="h-11"
          disabled={criando || nome.trim() === ''}
          onClick={() => void criar()}
        >
          Criar casa
        </Button>
        <Button variant="ghost" size="sm" onClick={() => void sair()}>
          Sair
        </Button>
      </div>
    </Moldura>
  )
}

function Inicio({ usuario }: { usuario: Usuario }) {
  const veiculos = useVeiculosAtivos()
  const todos = useTodosOsVeiculos()
  const postos = usePostosOrdenados()
  const usuarios = useUsuariosAtivos()
  const recentes = useAbastecimentosRecentes(10)
  const pendentes = useIdsPendentes()
  const ultimoVeiculoId = useUltimoVeiculoDoUsuario(usuario.id)

  const [aberto, setAberto] = useState<'nenhum' | 'abastecimento' | 'veiculo'>('nenhum')
  const [veiculoEscolhido, setVeiculoEscolhido] = useState<string | null>(null)
  const registrosDoVeiculo = useAbastecimentosDoVeiculo(
    veiculoEscolhido ?? ultimoVeiculoId ?? null,
  )

  const semVeiculo = veiculos !== undefined && veiculos.length === 0

  return (
    <Moldura>
      <header className="flex items-baseline justify-between">
        <h1 className="text-xl font-semibold tracking-tight">Garagem</h1>
        <Button variant="ghost" size="xs" onClick={() => void sair()}>
          Sair
        </Button>
      </header>

      <p className="mt-1 text-sm text-muted-foreground">
        Fase 3: registro funcionando. O Início da 6.4 entra na fase 4.
      </p>

      <section className="mt-6 flex flex-1 flex-col gap-2">
        {recentes === undefined && <p className="text-sm text-muted-foreground">Carregando.</p>}

        {recentes?.length === 0 && (
          <p className="text-sm text-muted-foreground">
            {semVeiculo
              ? 'Cadastre um veículo para começar.'
              : 'Nenhum abastecimento ainda. Toque no + para registrar.'}
          </p>
        )}

        {recentes?.map((linha) => {
          const veiculo = todos?.find((item) => item.id === linha.veiculo_id)
          return (
            <article
              key={linha.id}
              className="flex items-stretch overflow-hidden rounded-lg border bg-card"
            >
              <span
                aria-hidden
                className="w-1 shrink-0"
                style={{
                  backgroundColor:
                    veiculo === undefined ? 'transparent' : CORES_VEICULO[veiculo.cor].hex,
                }}
              />
              <div className="flex flex-1 items-center justify-between px-3 py-2.5">
                <div>
                  <p className="text-sm font-medium">{veiculo?.apelido ?? 'Veículo'}</p>
                  <p className="text-xs text-muted-foreground tabular-nums">
                    {formatarDataCurta(linha.data)}
                    {pendentes?.has(linha.id) === true && ' · pendente'}
                  </p>
                </div>
                <p className="text-sm font-semibold tabular-nums">
                  {formatarMoeda(linha.valor_total)}
                </p>
              </div>
            </article>
          )
        })}
      </section>

      {/* 6.1: o (+) elevado e sempre alcançável com o polegar. */}
      <div className="sticky bottom-0 flex gap-2 bg-background pt-4 pb-2">
        <Button variant="outline" size="lg" className="h-12" onClick={() => setAberto('veiculo')}>
          Veículo
        </Button>
        <Button
          size="lg"
          className="h-12 flex-1 text-base"
          disabled={semVeiculo}
          onClick={() => setAberto('abastecimento')}
        >
          + Abastecimento
        </Button>
      </div>

      <Sheet
        open={aberto !== 'nenhum'}
        onOpenChange={(estaAberto) => !estaAberto && setAberto('nenhum')}
      >
        <SheetContent side="bottom" className="max-h-[92dvh] overflow-y-auto">
          <SheetHeader>
            <SheetTitle>
              {aberto === 'veiculo' ? 'Novo veículo' : 'Novo abastecimento'}
            </SheetTitle>
          </SheetHeader>

          <div className="px-4 pb-6">
            {aberto === 'veiculo' && (
              <FormularioDeVeiculo
                casaId={usuario.casa_id}
                veiculos={todos ?? []}
                aoCriar={() => setAberto('nenhum')}
                aoCancelar={() => setAberto('nenhum')}
              />
            )}

            {aberto === 'abastecimento' && veiculos !== undefined && (
              <FormularioDeAbastecimento
                contexto={{ casa_id: usuario.casa_id, usuario_id: usuario.id }}
                veiculos={veiculos}
                postos={postos ?? []}
                usuarios={usuarios ?? []}
                ultimoVeiculoId={ultimoVeiculoId ?? null}
                registrosDoVeiculo={registrosDoVeiculo ?? []}
                aoEscolherVeiculo={setVeiculoEscolhido}
                aoSalvar={() => setAberto('nenhum')}
                aoCancelar={() => setAberto('nenhum')}
              />
            )}
          </div>
        </SheetContent>
      </Sheet>
    </Moldura>
  )
}
