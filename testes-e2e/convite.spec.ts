import { expect, test, type Page } from '@playwright/test'

import { instalarServidor, semearSessao, type ServidorDeTeste } from './apoio'

/**
 * O lado do convidado da 5.10, ponta a ponta.
 *
 * **Por que esta camada e não só a unidade.** `dominio/convite.test.ts` prova
 * que a mensagem do banco vira a frase certa, e o harness SQL prova que a
 * `aceitar_convite` recusa nos três casos. Nenhum dos dois prova que a frase
 * chega na tela de quem recebeu o link — e era exatamente essa a lacuna que
 * deixou o app sem caminho de entrada por convite. É o que este arquivo cobre.
 *
 * Service worker bloqueado: o assunto aqui é o app conversando com o servidor, e
 * o service worker não participa dessa decisão. Mesma razão do bloco de drenagem
 * em `sync-offline.spec.ts`.
 */
test.use({ serviceWorkers: 'block' })

/** 32 caracteres, o mínimo do `convite_token_ck`. */
const TOKEN = 'a1b2c3d4e5f60718293a4b5c6d7e8f90'

let servidor: ServidorDeTeste

/**
 * Abre o app pelo link de convite, no estado do convidado: autenticado e sem
 * linha em `usuario`, que é a fase `sem-casa` da 6.2.
 */
async function abrirPeloLink(pagina: Page): Promise<void> {
  await pagina.goto(`/?convite=${TOKEN}`)
}

test.beforeEach(async ({ context }) => {
  await semearSessao(context)
  servidor = await instalarServidor(context, { semUsuario: true })
})

test.describe('convite recusado', () => {
  /**
   * Os três casos que a `aceitar_convite` distingue, com o texto exato dos
   * `raise` dela. Cada um tem uma ação diferente para o convidado, e é por isso
   * que a frase não pode ser genérica.
   */
  const casos = [
    {
      nome: 'inválido',
      doServidor: 'Convite inválido',
      naTela: 'não é válido',
      pedeOutro: true,
    },
    {
      nome: 'expirado',
      doServidor: 'Convite expirado',
      naTela: 'venceu',
      pedeOutro: true,
    },
    {
      nome: 'já usado',
      doServidor: 'Convite já utilizado',
      naTela: 'já foi usado',
      pedeOutro: true,
    },
  ]

  for (const caso of casos) {
    test(`token ${caso.nome}: diz o que aconteceu e o que fazer`, async ({ page }) => {
      servidor.responderConvite(caso.doServidor)
      await abrirPeloLink(page)

      // Presença primeiro: a frase da recusa é o que ancora o instante da
      // medição, sem o que as asserções de ausência abaixo seriam vácuas
      // (13.10, terceiro modo de falha).
      await expect(page.getByText(caso.naTela)).toBeVisible({ timeout: 15_000 })

      if (caso.pedeOutro) {
        await expect(page.getByText(/peça (outro|um novo)/i)).toBeVisible()
      }

      // A frase é para quem não sabe o que é token, então a palavra não aparece.
      await expect(page.getByText(/token/i)).toHaveCount(0)
      // E a mensagem crua do banco também não: ela é a fonte, não a saída.
      await expect(page.getByText(caso.doServidor, { exact: true })).toHaveCount(0)

      // O convidado não fica preso: o campo continua ali para colar outro link.
      await expect(page.getByLabel('Link do convite')).toBeVisible()
      await expect(page.getByRole('button', { name: 'Entrar na casa' })).toBeVisible()
    })
  }

  /**
   * Token recusado é token morto. Se ele sobrevivesse no armazenamento, a
   * próxima abertura tentaria de novo e mostraria o mesmo erro sem a pessoa ter
   * pedido nada — e ela não teria como sair desse estado.
   */
  test('o token recusado não volta a ser tentado ao reabrir', async ({ page }) => {
    servidor.responderConvite('Convite expirado')
    await abrirPeloLink(page)
    await expect(page.getByText('venceu')).toBeVisible({ timeout: 15_000 })

    await page.goto('/')

    // Sem token pendente, o onboarding abre na escolha do passo 1 da 6.3, e
    // não no ramo do convite. A presença deste botão é a prova de que o token
    // não foi retentado.
    await expect(page.getByRole('button', { name: 'Criar uma casa' })).toBeVisible({
      timeout: 15_000,
    })
    await expect(page.getByText('venceu')).toHaveCount(0)
  })
})

test.describe('convite aceito', () => {
  test('entra na casa e cai no app, sem tocar em nada', async ({ page }) => {
    servidor.responderConvite('aceitar')
    await abrirPeloLink(page)

    // A tab bar é o sinal de que a sessão virou `pronta`: a linha de `usuario`
    // chegou pelo pull depois do aceite.
    await expect(page.getByRole('navigation', { name: 'Navegação principal' })).toBeVisible(
      { timeout: 20_000 },
    )

    // Entra como membro (5.10), não como admin.
    const usuario = servidor.linhas('usuario')[0]
    expect(usuario?.papel).toBe('membro')
    expect(usuario?.casa_id).toBe('00000000-0000-4000-8000-000000000001')
  })

  test('o token sai da barra de endereços na captura', async ({ page }) => {
    servidor.responderConvite('aceitar')
    await abrirPeloLink(page)
    await expect(page.getByRole('navigation', { name: 'Navegação principal' })).toBeVisible(
      { timeout: 20_000 },
    )

    // Credencial de entrada na casa não fica no histórico do navegador nem em
    // captura de tela, e a URL limpa é o que impede o recarregamento de tentar
    // aceitar de novo um convite já usado.
    expect(page.url()).not.toContain(TOKEN)
    expect(page.url()).not.toContain('convite=')
  })
})

test.describe('as duas portas da 6.3', () => {
  test('sem link, o passo 1 oferece as duas escolhas', async ({ page }) => {
    await page.goto('/')

    await expect(page.getByRole('button', { name: 'Criar uma casa' })).toBeVisible({
      timeout: 15_000,
    })
    await expect(page.getByRole('button', { name: 'Tenho um convite' })).toBeVisible()
  })

  test('o link colado à mão funciona igual ao clicado', async ({ page }) => {
    servidor.responderConvite('aceitar')
    await page.goto('/')

    await page.getByRole('button', { name: 'Tenho um convite' }).click()
    await page.getByLabel('Link do convite').fill(`https://exemplo.app/?convite=${TOKEN}`)
    await page.getByRole('button', { name: 'Entrar na casa' }).click()

    await expect(page.getByRole('navigation', { name: 'Navegação principal' })).toBeVisible(
      { timeout: 20_000 },
    )
  })

  /**
   * Link errado não chega ao servidor: o motivo é local e a frase é a mesma de
   * token inválido, porque para quem colou a ação é a mesma — conferir o link.
   */
  test('link sem token nem chega ao servidor', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('button', { name: 'Tenho um convite' }).click()

    const antes = servidor.requisicoes()
    await page.getByLabel('Link do convite').fill('https://exemplo.app/')
    await page.getByRole('button', { name: 'Entrar na casa' }).click()

    await expect(page.getByText('não é válido')).toBeVisible()
    expect(servidor.requisicoes()).toBe(antes)
  })
})
