import type { BrowserContext, Page } from '@playwright/test'

/**
 * O Supabase que o teste ponta a ponta enxerga: um servidor em memória atrás de
 * `page.route`.
 *
 * Mesma decisão do `servidor-falso.ts` da camada de sync, pelo mesmo motivo: o
 * critério de aceite 4 é registrar em modo avião, voltar a conexão e não
 * duplicar, e isso não tem como ser verificado contra um projeto Supabase de
 * verdade num teste automatizado. O que este arquivo imita é o que o sync
 * depende de ser verdade — `atualizado_em` do servidor, upsert idempotente por
 * `id`, linha devolvida na escrita — e nada mais. RLS e triggers têm a camada
 * própria deles (13.10).
 */

export const ID_DE_AUTH = '10000000-0000-4000-8000-000000000001'
export const ID_CASA = '00000000-0000-4000-8000-000000000001'
export const ID_VEICULO = '20000000-0000-4000-8000-000000000001'

const CRIACAO = '2026-08-01T12:00:00.000Z'

type Linha = Record<string, unknown>

export type ServidorDeTeste = {
  linhas: (tabela: string) => Linha[]
  requisicoes: () => number
  /**
   * Desliga a rede de verdade para a página.
   *
   * `context.setOffline` não basta, e descobrir isso custou um teste vermelho:
   * `page.route` intercepta **antes** da camada de rede, então a rota
   * interceptada responde normalmente com o contexto marcado como offline, e o
   * registro chegava no servidor em pleno modo avião. Quem manda aqui é esta
   * chave, que faz toda requisição abortar.
   *
   * O `setOffline` continua sendo usado junto, porque é ele que faz o
   * `navigator.onLine` virar `false` e o banner da 7.3 aparecer.
   */
  desligarRede: () => void
  ligarRede: () => void
  /**
   * Decide o que a próxima `aceitar_convite` responde (5.10).
   *
   * `'aceitar'` cria a linha de `usuario` como a função de verdade faria, então
   * o pull seguinte a traz e a sessão vira `pronta`. Qualquer outra string é a
   * mensagem de um `raise exception`, no mesmo formato de erro que o PostgREST
   * devolve — é assim que os três motivos de recusa da 5.10 ficam observáveis
   * sem precisar de um Postgres.
   */
  responderConvite: (resposta: 'aceitar' | string) => void
}

/**
 * Instala a interceptação e devolve o estado do servidor.
 *
 * O `usuario` vem semeado por padrão: sem ele o app manda para o onboarding
 * (6.2), e o fluxo que interessa na maioria dos testes é o de quem já tem casa.
 *
 * `semUsuario` serve ao caminho do convidado da 5.10, que é justamente quem
 * está autenticado e **não** tem linha em `usuario` — a fase `sem-casa` da 6.2.
 */
export async function instalarServidor(
  contexto: BrowserContext,
  opcoes: { semUsuario?: boolean } = {},
): Promise<ServidorDeTeste> {
  const tabelas = new Map<string, Map<string, Linha>>()
  let relogio = Date.parse('2026-08-20T12:00:00.000Z')
  let requisicoes = 0
  let comRede = true

  const tabela = (nome: string) => {
    const existente = tabelas.get(nome)
    if (existente !== undefined) return existente
    const nova = new Map<string, Linha>()
    tabelas.set(nome, nova)
    return nova
  }

  const proximoInstante = () => {
    relogio += 1000
    return new Date(relogio).toISOString()
  }

  tabela('casa').set(ID_CASA, {
    id: ID_CASA,
    nome: 'Casa de teste',
    criada_em: CRIACAO,
    atualizado_em: CRIACAO,
  })
  let respostaDoConvite: 'aceitar' | string = 'aceitar'

  const semearUsuario = () =>
    tabela('usuario').set(ID_DE_AUTH, {
    id: ID_DE_AUTH,
    casa_id: ID_CASA,
    email: 'teste@exemplo.com',
    nome: 'Pessoa de Teste',
    foto_url: null,
    papel: 'admin',
    criado_em: CRIACAO,
    atualizado_em: proximoInstante(),
    removido_em: null,
  })

  if (opcoes.semUsuario !== true) semearUsuario()

  tabela('veiculo').set(ID_VEICULO, {
    id: ID_VEICULO,
    casa_id: ID_CASA,
    apelido: 'Civic de teste',
    tipo: 'carro',
    cor: 'azul',
    combustiveis_aceitos: ['gasolina', 'etanol'],
    combustivel_padrao: 'gasolina',
    marca: null,
    modelo: null,
    ano: null,
    placa: null,
    arquivado_em: null,
    criado_em: CRIACAO,
    atualizado_em: CRIACAO,
  })

  /**
   * Pega-tudo, registrado **primeiro** para ter a menor precedência: no
   * Playwright vale a rota registrada por último, então as específicas abaixo
   * continuam ganhando dos seus próprios caminhos.
   *
   * É ele que torna o teste offline honesto para o resto: requisição servida
   * pelo service worker nunca chega na camada de rede, então o que abre com tudo
   * abortado abriu do precache — e não porque alguma interceptação foi generosa.
   */
  await contexto.route('**/*', async (rota) => {
    if (comRede) {
      await rota.fallback()
      return
    }
    await rota.abort('internetdisconnected')
  })

  await contexto.route('**/rest/v1/**', async (rota) => {
    // A rota específica ganha do pega-tudo, então a checagem de rede é repetida
    // aqui: é este handler que responde pelo Supabase nos dois estados.
    if (!comRede) {
      await rota.abort('internetdisconnected')
      return
    }

    requisicoes += 1
    const requisicao = rota.request()
    const url = new URL(requisicao.url())
    const nome = url.pathname.split('/').pop() ?? ''
    const armazenada = tabela(nome)

    if (requisicao.method() === 'GET') {
      const desde = (url.searchParams.get('atualizado_em') ?? 'gt.').slice(3)
      const encontradas = [...armazenada.values()]
        .filter((linha) => String(linha.atualizado_em) > desde)
        .sort((a, b) => String(a.atualizado_em).localeCompare(String(b.atualizado_em)))

      await rota.fulfill({ json: encontradas })
      return
    }

    // Upsert. O PostgREST aceita objeto ou array; o sync manda objeto.
    const corpo = requisicao.postDataJSON() as Linha | Linha[]
    const recebidas = Array.isArray(corpo) ? corpo : [corpo]
    const gravadas = recebidas.map((linha) => {
      const id = String(linha.id)
      const anterior = armazenada.get(id)
      const gravada = {
        ...linha,
        // Imutável no update (13.5).
        criado_em: anterior?.criado_em ?? linha.criado_em ?? proximoInstante(),
        atualizado_em: proximoInstante(),
      }
      armazenada.set(id, gravada)
      return gravada
    })

    await rota.fulfill({ json: gravadas })
  })

  /**
   * O `rpc/`, que o handler de tabela acima trataria como uma tabela chamada
   * `aceitar_convite`. Registrada depois para ganhar precedência.
   */
  await contexto.route('**/rest/v1/rpc/**', async (rota) => {
    if (!comRede) {
      await rota.abort('internetdisconnected')
      return
    }

    requisicoes += 1
    const nome = new URL(rota.request().url()).pathname.split('/').pop() ?? ''

    if (nome !== 'aceitar_convite') {
      await rota.fulfill({ status: 404, json: { message: `sem rpc ${nome}` } })
      return
    }

    if (respostaDoConvite !== 'aceitar') {
      // O formato de erro do PostgREST. `P0001` é o que `raise exception` sem
      // `errcode` produz, e é por isso que o cliente distingue os motivos pelo
      // texto e não pelo código (ver `dominio/convite.ts`).
      await rota.fulfill({
        status: 400,
        json: {
          message: respostaDoConvite,
          code: 'P0001',
          details: null,
          hint: null,
        },
      })
      return
    }

    // O que a função de verdade faz: insere o usuário como membro da casa do
    // convite. O pull seguinte traz a linha e a sessão vira `pronta`.
    semearUsuario()
    tabela('usuario').set(ID_DE_AUTH, {
      ...(tabela('usuario').get(ID_DE_AUTH) ?? {}),
      papel: 'membro',
      atualizado_em: proximoInstante(),
    })
    await rota.fulfill({ json: ID_CASA })
  })

  /**
   * O `/auth`, que precisa responder de verdade.
   *
   * A primeira versão desta rota devolvia 400 para tudo, e isso derrubou o teste
   * de um jeito instrutivo: ao voltar a conexão, o `supabase-js` tenta renovar o
   * token, tratou o 400 como sessão inválida, emitiu `SIGNED_OUT`, e o provedor
   * de sessão desligou os gatilhos de sincronização junto — o `online` chegava
   * num app que já não estava mais ouvindo. Sintoma no teste: o registro ficava
   * pendente para sempre.
   *
   * Não é defeito do app: refresh que falha **é** sessão inválida, e derrubar o
   * sync nesse caso é o certo. Era o teste que estava mentindo sobre o servidor.
   */
  await contexto.route('**/auth/v1/**', async (rota) => {
    await rota.fulfill({ json: { ...sessaoDeTeste(), user: sessaoDeTeste().user } })
  })

  return {
    linhas: (nome) => [...tabela(nome).values()],
    requisicoes: () => requisicoes,
    desligarRede: () => {
      comRede = false
    },
    ligarRede: () => {
      comRede = true
    },
    responderConvite: (resposta) => {
      respostaDoConvite = resposta
    },
  }
}

/**
 * Escreve a sessão antes de qualquer script da página rodar.
 *
 * A chave é a que o `supabase-js` deriva da URL do projeto:
 * `sb-<primeiro rótulo do host>-auth-token`. `expires_at` fica longe para que o
 * cliente não tente renovar o token no meio do teste.
 */
/** A sessão que o teste usa, no formato que o `supabase-js` espera. */
export function sessaoDeTeste() {
  return {
    access_token: 'token-de-teste',
    refresh_token: 'refresh-de-teste',
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: Math.floor(Date.parse('2099-01-01T00:00:00.000Z') / 1000),
    user: {
      id: ID_DE_AUTH,
      aud: 'authenticated',
      role: 'authenticated',
      email: 'teste@exemplo.com',
      app_metadata: {},
      user_metadata: { name: 'Pessoa de Teste' },
      created_at: CRIACAO,
    },
  }
}

export async function semearSessao(contexto: BrowserContext): Promise<void> {
  const sessao = sessaoDeTeste()

  await contexto.addInitScript(
    ([chave, valor]) => {
      window.localStorage.setItem(chave, valor)
    },
    ['sb-teste-auth-token', JSON.stringify(sessao)] as const,
  )
}

/** Espera o service worker assumir, que é o que torna a próxima abertura offline. */
export async function esperarServiceWorker(pagina: Page): Promise<void> {
  await pagina.waitForFunction(
    () => navigator.serviceWorker.controller !== null,
    undefined,
    { timeout: 30_000 },
  )
}
