import { useCallback, useEffect, useState } from 'react'

import { aceitarConvite, criarCasa, entrarComGoogle, sair } from '@/dados/auth'
import {
  useAbastecimentosAtivos,
  useAbastecimentosDoVeiculo,
  useCasa,
  useIdsPendentes,
  usePostosOrdenados,
  useTodosOsPostos,
  useTodosOsVeiculos,
  useUltimoVeiculoDoUsuario,
  useUsuariosAtivos,
  useVeiculosAtivos,
} from '@/dados/consultas'
import { sincronizar } from '@/dados/sync'
import { mensagemDoErro } from '@/dados/erro'
import { useSessao } from '@/app/contexto-de-sessao'
import {
  convitePendente,
  esquecerConvitePendente,
} from '@/app/convite-recebido'
import { erroDeLoginPendente, esquecerErroDeLogin } from '@/app/erro-de-login'
import { AvisoDeVersaoNova, BannerDeConexao } from '@/app/estado-da-conexao'
import { ProvedorDeSessao } from '@/app/sessao'
import { TabBar, type Aba } from '@/app/navegacao'
import { DetalheDeAbastecimento } from '@/features/abastecimento/detalhe'
import { FormularioDeAbastecimento } from '@/features/abastecimento/formulario'
import { Historico } from '@/features/abastecimento/historico'
import { Ajustes } from '@/features/ajustes/ajustes'
import { Exportacao } from '@/features/exportacao/exportacao'
import { Inicio } from '@/features/dashboard/inicio'
import { FormularioDeVeiculo } from '@/features/veiculo/formulario'
import { DetalheDeVeiculo, ListaDeVeiculos } from '@/features/veiculo/veiculos'
import {
  mesDeHoje,
  motivoDaRecusa,
  textoDaRecusa,
  textoDoErroDeLogin,
  tokenDoTexto,
  veiculoEstaAtivo,
  type Mes,
  type Usuario,
  type Veiculo,
} from '@/dominio'
import { Button } from '@/ui/button'
import { Input } from '@/ui/input'
import { Label } from '@/ui/label'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/ui/sheet'

/**
 * A casca do app: login (6.2), onboarding (6.3), as quatro abas da 6.1 e as
 * folhas de formulário e detalhe.
 *
 * Navegação por estado, sem router. São quatro abas e duas telas de detalhe, e a
 * 13.2 escolheu SPA estática sem SSR: um router traria rota, história e
 * carregamento assíncrono para resolver um problema que não existe aqui. Quando
 * a exportação (seção 9) pedir link compartilhável, o custo de trocar é baixo.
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
      return <Aviso texto="Buscando sua casa. Na primeira vez o app precisa de conexão." />
    case 'sem-casa':
      return <Onboarding />
    case 'pronta':
      // Quem já tem casa não tem o que aceitar: um usuário pertence a
      // exatamente uma (4.2), e múltiplas casas por usuário está fora da v1
      // (seção 10). É o caso de quem reabre o próprio link de convite, e o
      // token pendente é descartado em silêncio para que ele não fique
      // esperando uma tela de aceite que nunca vem.
      esquecerConvitePendente()
      return <Aplicacao usuario={sessao.usuario} />
  }
}

function Moldura({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col px-6 pt-6">{children}</main>
  )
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
  // O erro da volta do Supabase, quando houver, abre a tela já exibido.
  const [erro, setErro] = useState<{ texto: string; codigo: string | null } | null>(
    () => {
      const doRetorno = erroDeLoginPendente()
      return doRetorno === null
        ? null
        : { texto: textoDoErroDeLogin(doRetorno.motivo), codigo: doRetorno.codigo }
    },
  )
  useEffect(() => esquecerErroDeLogin(), [])

  // Entre o toque e a saída para o Google o botão fica desligado: dois toques
  // abririam duas tentativas, e só a última vale para o Supabase.
  const [abrindo, setAbrindo] = useState(false)
  useEffect(() => {
    // Voltar do Google pelo botão voltar restaura esta página do bfcache com o
    // estado de antes da saída, ou seja, com o botão desligado para sempre.
    const aoMostrar = (evento: PageTransitionEvent) => {
      if (evento.persisted) setAbrindo(false)
    }
    window.addEventListener('pageshow', aoMostrar)
    return () => window.removeEventListener('pageshow', aoMostrar)
  }, [])

  // Quem chegou por link de convite precisa saber que o login é um passo do
  // aceite, e não um cadastro que talvez não leve a nada (5.10).
  const convidado = convitePendente() !== null

  return (
    <Moldura>
      <div className="mt-32 flex flex-col gap-6">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Garagem</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {convidado
              ? 'Você foi convidado para uma casa. Entre com o Google para aceitar.'
              : 'O abastecimento da casa, sem grupo de WhatsApp.'}
          </p>
        </div>
        <Button
          size="lg"
          className="h-11"
          disabled={abrindo}
          onClick={() => {
            setAbrindo(true)
            setErro(null)
            // Sucesso aqui é o navegador saindo da página, então só a falha
            // devolve o botão.
            void entrarComGoogle().catch((falha: unknown) => {
              setAbrindo(false)
              setErro({ texto: mensagemDoErro(falha, 'Não deu para entrar.'), codigo: null })
            })
          }}
        >
          {abrindo ? 'Abrindo o Google' : 'Entrar com Google'}
        </Button>
        {erro !== null && (
          <div className="flex flex-col gap-1">
            <p className="text-sm text-destructive">{erro.texto}</p>
            {erro.codigo !== null && (
              <p className="text-xs text-muted-foreground">Código: {erro.codigo}</p>
            )}
          </div>
        )}
      </div>
    </Moldura>
  )
}

/**
 * 6.3: só para quem não tem casa.
 *
 * Passo 1 é a escolha entre as duas portas de entrada da 13.4, e ela abre já no
 * ramo do convite quando há um token pendente — quem clicou no link não deve
 * ter que escolher de novo o que já escolheu clicando.
 *
 * As duas portas são irreversíveis em direções diferentes e é por isso que a
 * escolha existe: criar casa faz de você admin de uma casa nova, e aceitar
 * convite faz de você membro de uma que já existe. Um usuário pertence a
 * exatamente uma casa (4.2), então oferecer "criar" para quem tem link na mão
 * seria oferecer o caminho errado no momento em que ele é mais fácil de tomar
 * por engano.
 */
function Onboarding() {
  const [ramo, setRamo] = useState<'escolha' | 'criar' | 'convite'>(
    convitePendente() !== null ? 'convite' : 'escolha',
  )

  return (
    <Moldura>
      <div className="mt-24 flex flex-col gap-6">
        {ramo === 'escolha' ? (
          <>
            <div>
              <h1 className="text-2xl font-semibold tracking-tight">Bem-vindo</h1>
              <p className="mt-1 text-sm text-muted-foreground">
                Você ainda não faz parte de nenhuma casa.
              </p>
            </div>
            <Button size="lg" className="h-11" onClick={() => setRamo('criar')}>
              Criar uma casa
            </Button>
            <Button
              variant="outline"
              size="lg"
              className="h-11"
              onClick={() => setRamo('convite')}
            >
              Tenho um convite
            </Button>
          </>
        ) : ramo === 'criar' ? (
          <CriarCasa aoVoltar={() => setRamo('escolha')} />
        ) : (
          <AceitarConvite aoVoltar={() => setRamo('escolha')} />
        )}

        <Button variant="ghost" size="sm" onClick={() => void sair()}>
          Sair
        </Button>
      </div>
    </Moldura>
  )
}

/** Passo 2 da 6.3. Quem cria vira admin automaticamente (3.3). */
function CriarCasa({ aoVoltar }: { aoVoltar: () => void }) {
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
      setErro(mensagemDoErro(falha, 'Não foi possível criar a casa.'))
    } finally {
      setCriando(false)
    }
  }

  return (
    <>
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
      <Button variant="ghost" size="sm" onClick={aoVoltar}>
        ‹ Voltar
      </Button>
    </>
  )
}

/**
 * O outro lado da 5.10: o convidado entra na casa como membro.
 *
 * Tenta sozinho quando há token pendente, porque quem clicou no link e entrou
 * com o Google já disse o que queria duas vezes — pedir um terceiro toque para
 * confirmar seria pedir a mesma coisa de novo. Sem token pendente, o campo
 * aceita o link colado à mão, que é o caminho de quem abriu o app antes de abrir
 * o link, ou de quem está num navegador que bloqueia armazenamento.
 *
 * A recusa não é tratada como erro genérico: os quatro motivos da
 * `aceitar_convite` têm ações diferentes, e `textoDaRecusa` diz qual (5.10).
 */
function AceitarConvite({ aoVoltar }: { aoVoltar: () => void }) {
  const pendente = convitePendente()
  const [texto, setTexto] = useState(pendente ?? '')
  const [aceitando, setAceitando] = useState(pendente !== null)
  const [recusa, setRecusa] = useState<string | null>(null)

  /**
   * A chamada em si, com o token já validado.
   *
   * **Devolve a recusa em vez de escrevê-la no estado**, e não mexe em estado
   * nenhum. É isso que deixa os dois caminhos — o link e o campo colado —
   * usarem a mesma função sem que um deles precise de `setState` no meio de um
   * efeito: cada chamador decide o que fazer com o retorno, no momento em que
   * ele já sabe se ainda está montado.
   *
   * `null` é sucesso. O desfecho feliz não devolve nada porque não há tela para
   * atualizar: a chegada da linha de `usuario` muda a fase da sessão e este
   * componente sai do ar.
   */
  const aceitar = useCallback(async (token: string): Promise<string | null> => {
    try {
      await aceitarConvite(token)
      // O token cumpriu o papel: a partir daqui o app tem casa, e um token já
      // usado só produziria "convite já utilizado" numa reabertura.
      esquecerConvitePendente()
      // A linha de `usuario` nasce dentro da função (13.4); o sync a traz, e é
      // a chegada dela que muda a fase da sessão para `pronta`.
      await sincronizar()
      return null
    } catch (falha) {
      // Token recusado é token morto: guardá-lo faria a próxima abertura
      // tentar de novo e mostrar o mesmo erro sem a pessoa ter pedido.
      esquecerConvitePendente()
      return textoDaRecusa(motivoDaRecusa(mensagemDoErro(falha, '')))
    }
  }, [])

  /** O caminho do link colado à mão, onde o clique é que muda o estado. */
  async function aceitarDigitado() {
    const token = tokenDoTexto(texto)
    if (token === null) {
      setRecusa(textoDaRecusa('invalido'))
      return
    }
    setRecusa(null)
    setAceitando(true)
    const recusado = await aceitar(token)
    if (recusado !== null) {
      setRecusa(recusado)
      setAceitando(false)
    }
  }

  // Só para o token que veio do link. Colado à mão, quem dispara é o botão.
  //
  // É um efeito legítimo pelo critério da própria regra: o trabalho é falar com
  // um sistema externo, e o único `setState` acontece depois do `await`, no
  // tratamento da recusa. `vivo` evita escrever estado em componente que já
  // saiu de tela — o desfecho feliz desmonta este componente, porque a sessão
  // vira `pronta`.
  useEffect(() => {
    if (pendente === null) return
    let vivo = true
    void (async () => {
      const recusado = await aceitar(pendente)
      if (vivo && recusado !== null) {
        setRecusa(recusado)
        setAceitando(false)
      }
    })()
    return () => {
      vivo = false
    }
  }, [pendente, aceitar])

  if (aceitando) {
    return (
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Entrando na casa</h1>
        <p className="mt-1 text-sm text-muted-foreground">Um instante.</p>
      </div>
    )
  }

  return (
    <>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Tenho um convite</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Cole o link que você recebeu. Ele vale 7 dias e serve uma vez só.
        </p>
      </div>

      {recusa !== null && (
        <div className="rounded-lg bg-muted p-3">
          <p className="text-sm">{recusa}</p>
        </div>
      )}

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="convite">Link do convite</Label>
        <Input
          id="convite"
          autoFocus
          value={texto}
          onChange={(evento) => setTexto(evento.target.value)}
          placeholder="https://…/?convite=…"
          className="h-11"
        />
      </div>

      <Button
        size="lg"
        className="h-11"
        disabled={texto.trim() === ''}
        onClick={() => void aceitarDigitado()}
      >
        Entrar na casa
      </Button>
      <Button variant="ghost" size="sm" onClick={aoVoltar}>
        ‹ Voltar
      </Button>
    </>
  )
}

type Folha =
  | { tipo: 'nenhuma' }
  | { tipo: 'novo-abastecimento' }
  | { tipo: 'detalhe-abastecimento'; id: string }
  | { tipo: 'editar-abastecimento'; id: string }
  | { tipo: 'novo-veiculo' }
  | { tipo: 'editar-veiculo'; id: string }
  | { tipo: 'exportar' }

function Aplicacao({ usuario }: { usuario: Usuario }) {
  const veiculosAtivos = useVeiculosAtivos()
  const veiculos = useTodosOsVeiculos()
  // Só os ativos, na ordem da 5.9: é a lista do seletor do formulário, e posto
  // arquivado não deve ser escolhível de novo.
  const postos = usePostosOrdenados()
  // O gerenciamento da 6.8 precisa dos arquivados, que o seletor da 6.5 não
  // mostra: sem eles não haveria como desarquivar. E as telas que só rotulam
  // registro antigo também usam esta lista, pela 4.4.
  const todosOsPostos = useTodosOsPostos()
  const usuarios = useUsuariosAtivos()
  const abastecimentos = useAbastecimentosAtivos()
  const casa = useCasa()
  const pendentes = useIdsPendentes()
  const ultimoVeiculoId = useUltimoVeiculoDoUsuario(usuario.id)

  const [aba, setAba] = useState<Aba>('inicio')
  // Passo 4 da 6.3, que só aparece uma vez, logo depois do primeiro veículo.
  const [mostrarDica, setMostrarDica] = useState(false)
  const [mes, setMes] = useState<Mes>(mesDeHoje())
  const [folha, setFolha] = useState<Folha>({ tipo: 'nenhuma' })
  const [veiculoAberto, setVeiculoAberto] = useState<string | null>(null)
  const [filtroDeVeiculo, setFiltroDeVeiculo] = useState<string | null>(null)

  // O aviso de odômetro da 5.5 precisa dos registros do veículo escolhido no
  // formulário, e é a tela que consulta o Dexie (13.3).
  const [veiculoNoFormulario, setVeiculoNoFormulario] = useState<string | null>(null)
  const registrosDoVeiculo = useAbastecimentosDoVeiculo(veiculoNoFormulario)

  const contexto = { casa_id: usuario.casa_id, usuario_id: usuario.id }
  const fechar = () => setFolha({ tipo: 'nenhuma' })
  const semVeiculo = veiculosAtivos !== undefined && veiculosAtivos.length === 0

  const registroDaFolha =
    folha.tipo === 'detalhe-abastecimento' || folha.tipo === 'editar-abastecimento'
      ? abastecimentos?.find((linha) => linha.id === folha.id)
      : undefined

  const veiculoDaFolha =
    folha.tipo === 'editar-veiculo'
      ? veiculos?.find((item) => item.id === folha.id)
      : undefined

  const detalheDeVeiculo =
    veiculoAberto === null ? undefined : veiculos?.find((item) => item.id === veiculoAberto)

  // Passos 3 e 4 da 6.3. Eles moram aqui, e não na tela de onboarding, porque a
  // linha de `usuario` chega antes: assim que `criar_casa` responde e o sync a
  // traz, a sessão já está pronta e o onboarding foi desmontado. Sem estes dois
  // passos, quem acabou de criar a casa cai num Início onde o (+) está
  // desabilitado sem dizer por quê, que é o oposto do critério de aceite 1.
  if (semVeiculo) {
    return (
      <Moldura>
        <div className="mt-16 flex flex-col gap-6">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Seu primeiro veículo</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Sem veículo não há o que abastecer. Dá para cadastrar os outros depois,
              na aba Veículos.
            </p>
          </div>
          <FormularioDeVeiculo
            casaId={usuario.casa_id}
            veiculos={veiculos ?? []}
            aoCriar={() => setMostrarDica(true)}
          />
        </div>
      </Moldura>
    )
  }

  if (mostrarDica) {
    return (
      <Moldura>
        <div className="mt-24 flex flex-col gap-6">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Pronto</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Instale o Garagem na tela inicial do celular: no Android, o menu do
              navegador tem "Adicionar à tela inicial"; no iPhone, o botão de
              compartilhar tem "Adicionar à Tela de Início". Ele abre como app, e
              registrar abastecimento passa a ser mais rápido que mandar mensagem
              no grupo.
            </p>
          </div>
          <Button size="lg" className="h-11" onClick={() => setMostrarDica(false)}>
            Começar
          </Button>
        </div>
      </Moldura>
    )
  }

  return (
    <Moldura>
      <header className="flex items-baseline justify-between">
        <h1 className="text-xl font-semibold tracking-tight">Garagem</h1>
        <div className="flex items-center gap-1">
          {/*
            6.1: o canto superior do Início é da exportação, e só do Início. Ela
            é contextual ao mês do seletor logo abaixo — em Veículos, Histórico e
            Ajustes não há mês na tela para o botão se referir.
          */}
          {aba === 'inicio' && (
            <Button
              variant="ghost"
              size="xs"
              onClick={() => setFolha({ tipo: 'exportar' })}
            >
              Exportar
            </Button>
          )}
        </div>
      </header>

      <div className="mt-3 flex flex-col gap-2">
        <AvisoDeVersaoNova />
        <BannerDeConexao />
      </div>

      <div className="mt-4 flex-1">
        {abastecimentos === undefined || veiculos === undefined ? (
          <p className="text-sm text-muted-foreground">Carregando.</p>
        ) : aba === 'inicio' ? (
          <Inicio
            mes={mes}
            aoTrocarMes={setMes}
            abastecimentos={abastecimentos}
            veiculos={veiculos}
            usuarios={usuarios ?? []}
            pendentes={pendentes}
            aoRegistrar={() => setFolha({ tipo: 'novo-abastecimento' })}
            aoAbrirHistorico={() => setAba('historico')}
            aoAbrirRegistro={(id) => setFolha({ tipo: 'detalhe-abastecimento', id })}
          />
        ) : aba === 'veiculos' ? (
          detalheDeVeiculo === undefined ? (
            <ListaDeVeiculos
              veiculos={veiculos}
              abastecimentos={abastecimentos}
              papel={usuario.papel}
              aoAbrir={setVeiculoAberto}
              aoCadastrar={() => setFolha({ tipo: 'novo-veiculo' })}
            />
          ) : (
            <DetalheDeVeiculo
              veiculo={detalheDeVeiculo}
              abastecimentos={abastecimentos}
              papel={usuario.papel}
              mes={mes}
              aoVoltar={() => setVeiculoAberto(null)}
              aoEditar={() => setFolha({ tipo: 'editar-veiculo', id: detalheDeVeiculo.id })}
              aoVerHistorico={() => {
                setFiltroDeVeiculo(detalheDeVeiculo.id)
                setAba('historico')
              }}
            />
          )
        ) : aba === 'historico' ? (
          <Historico
            key={filtroDeVeiculo ?? 'tudo'}
            abastecimentos={abastecimentos}
            veiculos={veiculos}
            // Todos, inclusive arquivados: quem rotula registro antigo precisa
            // do posto que existia então. Mesma lógica da 5.8 para veículo — o
            // que sai do seletor não sai do histórico (4.4).
            postos={todosOsPostos ?? []}
            usuarios={usuarios ?? []}
            pendentes={pendentes}
            filtroInicial={filtroDeVeiculo === null ? undefined : { veiculoId: filtroDeVeiculo }}
            aoAbrirRegistro={(id) => setFolha({ tipo: 'detalhe-abastecimento', id })}
          />
        ) : (
          <Ajustes
            usuario={usuario}
            casa={casa}
            usuarios={usuarios ?? []}
            postos={todosOsPostos ?? []}
          />
        )}
      </div>

      <TabBar
        aba={aba}
        aoTrocar={(proxima) => {
          setAba(proxima)
          if (proxima !== 'historico') setFiltroDeVeiculo(null)
          if (proxima !== 'veiculos') setVeiculoAberto(null)
        }}
        aoRegistrar={() => setFolha({ tipo: 'novo-abastecimento' })}
        podeRegistrar={!semVeiculo}
      />

      <Sheet open={folha.tipo !== 'nenhuma'} onOpenChange={(aberta) => !aberta && fechar()}>
        <SheetContent side="bottom" className="max-h-[92dvh] overflow-y-auto">
          <SheetHeader>
            <SheetTitle>{tituloDaFolha(folha)}</SheetTitle>
          </SheetHeader>

          <div className="px-4 pb-8">
            {(folha.tipo === 'novo-abastecimento' ||
              folha.tipo === 'editar-abastecimento') &&
              veiculosAtivos !== undefined && (
                <FormularioDeAbastecimento
                  contexto={contexto}
                  // Em edição o veículo do registro pode já ter sido arquivado, e
                  // a 5.8 mantém o registro editável: por isso a lista de chips
                  // inclui o veículo dele.
                  veiculos={
                    folha.tipo === 'editar-abastecimento' && registroDaFolha !== undefined
                      ? veiculosComOEscolhido(veiculos ?? [], registroDaFolha.veiculo_id)
                      : veiculosAtivos
                  }
                  postos={postos ?? []}
                  usuarios={usuarios ?? []}
                  ultimoVeiculoId={ultimoVeiculoId ?? null}
                  registrosDoVeiculo={registrosDoVeiculo ?? []}
                  aoEscolherVeiculo={setVeiculoNoFormulario}
                  emEdicao={folha.tipo === 'editar-abastecimento' ? registroDaFolha : undefined}
                  aoSalvar={fechar}
                  aoCancelar={fechar}
                />
              )}

            {folha.tipo === 'detalhe-abastecimento' && registroDaFolha !== undefined && (
              <DetalheDeAbastecimento
                registro={registroDaFolha}
                veiculo={veiculos?.find((item) => item.id === registroDaFolha.veiculo_id)}
                posto={todosOsPostos?.find((item) => item.id === registroDaFolha.posto_id)}
                usuarios={usuarios ?? []}
                usuario={{ id: usuario.id, papel: usuario.papel }}
                contexto={contexto}
                pendente={pendentes?.has(registroDaFolha.id) === true}
                aoEditar={() =>
                  setFolha({ tipo: 'editar-abastecimento', id: registroDaFolha.id })
                }
                aoExcluir={fechar}
              />
            )}

            {folha.tipo === 'exportar' && (
              <Exportacao
                mes={mes}
                casa={casa}
                abastecimentos={abastecimentos ?? []}
                veiculos={veiculos ?? []}
                usuarios={usuarios ?? []}
                // Todos: a tabela do PDF (9.2) rotula registro antigo, e posto
                // arquivado não pode virar célula vazia (4.4).
                postos={todosOsPostos ?? []}
              />
            )}

            {(folha.tipo === 'novo-veiculo' || folha.tipo === 'editar-veiculo') && (
              <FormularioDeVeiculo
                casaId={usuario.casa_id}
                veiculos={veiculos ?? []}
                emEdicao={veiculoDaFolha}
                aoCriar={fechar}
                aoCancelar={fechar}
              />
            )}
          </div>
        </SheetContent>
      </Sheet>
    </Moldura>
  )
}

function tituloDaFolha(folha: Folha): string {
  switch (folha.tipo) {
    case 'novo-abastecimento':
      return 'Novo abastecimento'
    case 'editar-abastecimento':
      return 'Editar abastecimento'
    case 'detalhe-abastecimento':
      return 'Abastecimento'
    case 'novo-veiculo':
      return 'Novo veículo'
    case 'editar-veiculo':
      return 'Editar veículo'
    case 'exportar':
      return 'Exportar'
    case 'nenhuma':
      return ''
  }
}

/** Os ativos mais o escolhido, mesmo que ele tenha sido arquivado (5.8). */
function veiculosComOEscolhido(
  veiculos: readonly Veiculo[],
  escolhidoId: string,
): Veiculo[] {
  return veiculos.filter(
    (veiculo) => veiculoEstaAtivo(veiculo) || veiculo.id === escolhidoId,
  )
}
