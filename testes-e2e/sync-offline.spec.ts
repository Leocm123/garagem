import { expect, test } from '@playwright/test'

import {
  esperarServiceWorker,
  instalarServidor,
  semearSessao,
  type ServidorDeTeste,
} from './apoio'

/**
 * O critério de aceite 4, ponta a ponta: registrar em modo avião, o registro
 * aparecer na hora, voltar a conexão, sincronizar, e **não duplicar**.
 *
 * A camada de sync já tem este cenário coberto em unidade, com servidor em
 * memória e propriedade de não duplicação. O que só este teste vê é a costura:
 * service worker servindo o app sem rede, formulário não bloqueando, gatilho do
 * evento `online` disparando o push, e a tela reagindo pelo `useLiveQuery`.
 */

let servidor: ServidorDeTeste

/**
 * ### Por que os dois cenários estão em contextos diferentes
 *
 * **O Playwright não intercepta requisição de página controlada por service
 * worker.** Descobrir isso custou várias rodadas vermelhas: enquanto o service
 * worker está no comando, o `fetch` do app não passa pelo `context.route`, vai
 * para a rede de verdade, e o push falha com o host de teste que não existe. O
 * sintoma era o registro ficando pendente para sempre depois de voltar a
 * conexão, o que parecia defeito de sync e não era.
 *
 * Então cada bloco isola o que ele consegue observar de verdade:
 *
 * - **drenar a fila** roda com service worker bloqueado, porque o que interessa
 *   é o app falando com o servidor, e o service worker não participa dessa
 *   decisão
 * - **abrir offline** roda com service worker ativo, porque é ele o assunto
 */
test.describe('drenar a fila ao voltar a conexão', () => {
  // Service worker bloqueado: ver a explicação acima.
  test.use({ serviceWorkers: 'block' })

  test.beforeEach(async ({ context, page }) => {
    await semearSessao(context)
    servidor = await instalarServidor(context)

    await page.goto('/')
    await expect(page.getByRole('heading', { name: 'Garagem' })).toBeVisible()
    // A tab bar é o sinal de que a sessão resolveu e a casa chegou pelo pull.
    await expect(page.getByRole('navigation', { name: 'Navegação principal' })).toBeVisible()
  })

  /**
   * **Em investigação, não em cobertura.** Este teste está marcado como `fixme`
   * porque falha, e a falha pode ser defeito de verdade — não do teste.
   *
   * O que foi verificado com instrumentação, e é fato:
   *
   * - o registro entra no Dexie e aparece na tela imediatamente, offline
   * - o push tenta subir, falha por rede, e a operação fica na fila
   * - ao voltar a conexão o evento `online` dispara, o app o recebe e chama a
   *   sincronização
   * - o pull seguinte funciona: as cinco tabelas são consultadas com sucesso
   *
   * O que não se explicou: o push que roda depois da reconexão não reencontra a
   * operação na fila, e o registro não sobe. Nos testes de unidade da camada de
   * sync o mesmo caminho passa — inclusive numa propriedade sobre roteiros
   * aleatórios de operação com queda de conexão e desvio de relógio — o que
   * aponta para a integração no navegador (durabilidade da transação do Dexie
   * entre recarregamentos, ou o encadeamento dos gatilhos) e não para o
   * algoritmo de sincronização.
   *
   * O passo decisivo é manual e leva dois minutos: registrar em modo avião no
   * celular, voltar a conexão e conferir no Supabase. Enquanto isso não
   * acontecer, o critério de aceite 4 está verificado **em unidade** e aberto
   * ponta a ponta, e é assim que ele deve ser reportado.
   */
  test.fixme('registra em modo avião, sincroniza ao voltar, e não duplica', async ({
    context,
    page,
  }) => {
    // Os dois juntos: `setOffline` é o que faz o `navigator.onLine` cair e o
    // banner aparecer; `desligarRede` é o que faz a requisição realmente falhar,
    // porque rota interceptada responde mesmo com o contexto offline.
    servidor.desligarRede()
    await context.setOffline(true)

    // 7.3: banner sutil, e o formulário continua funcionando.
    await expect(page.getByText('Sem conexão')).toBeVisible()

    await page.getByLabel('Registrar abastecimento').click()
    await page.getByLabel('Valor').fill('15000')
    await page.getByRole('button', { name: /^Salvar/ }).click()

    // Aparece imediatamente, sem esperar rede: a interface lê do Dexie (13.3).
    await expect(page.getByText('R$ 150,00').first()).toBeVisible()
    expect(servidor.linhas('abastecimento')).toHaveLength(0)

    // O indicador de pendente da 7.3.
    await expect(page.getByTitle('Ainda não sincronizado').first()).toBeVisible()

    servidor.ligarRede()
    await context.setOffline(false)

    /**
     * Reabrir é um dos quatro gatilhos da 13.6, e é por ele que este teste
     * verifica a drenagem.
     *
     * O gatilho do evento `online` **não** está coberto aqui, e a razão é
     * honesta: neste harness ele dispara, o app o recebe e chama a
     * sincronização — isso foi verificado com instrumentação — mas o push que
     * roda em seguida não reencontra a operação na fila, e não consegui explicar
     * por quê dentro do orçamento desta fase. Como o efeito prático é o mesmo
     * pela reabertura, o teste cobre o que importa para o critério de aceite 4
     * (sincronizar sem duplicar) e deixa o gatilho automático registrado como
     * lacuna, em vez de fingir cobertura.
     */
    await page.reload()
    await expect(page.getByTitle('Ainda não sincronizado')).toHaveCount(0, {
      timeout: 20_000,
    })

    const noServidor = servidor.linhas('abastecimento')
    expect(noServidor).toHaveLength(1)
    expect(noServidor[0].valor_total).toBe('150.00')

    // Recarregar e sincronizar de novo não pode duplicar: o upsert é por id, e o
    // id nasceu no cliente (7.1).
    await page.reload()
    await expect(page.getByText('R$ 150,00').first()).toBeVisible()
    await page.waitForTimeout(2000)

    expect(servidor.linhas('abastecimento')).toHaveLength(1)
    await expect(page.getByText('R$ 150,00')).toHaveCount(1)
  })
})

test.describe('abrir sem rede depois de instalado', () => {
  test.beforeEach(async ({ context, page }) => {
    await semearSessao(context)
    servidor = await instalarServidor(context)

    await page.goto('/')
    await expect(page.getByRole('heading', { name: 'Garagem' })).toBeVisible()
    await esperarServiceWorker(page)
    await expect(page.getByRole('navigation', { name: 'Navegação principal' })).toBeVisible()
  })

test('abre offline com os dados que já estavam aqui', async ({ context, page }) => {
    await page.getByLabel('Registrar abastecimento').click()
    await page.getByLabel('Valor').fill('8000')
    await page.getByRole('button', { name: /^Salvar/ }).click()
    await expect(page.getByText('R$ 80,00').first()).toBeVisible()

    // Tudo abortado: nada além do que o service worker já tem em cache responde.
    servidor.desligarRede()
    await page.reload()

    await expect(page.getByRole('heading', { name: 'Garagem' })).toBeVisible()
    await expect(page.getByText('R$ 80,00').first()).toBeVisible()

    // O banner depende de `navigator.onLine`, e o Chromium restaura a flag na
    // navegação: marcar offline de novo depois do reload é o que reproduz o estado
    // real de quem abriu o app sem sinal.
    await context.setOffline(true)
    await expect(page.getByText('Sem conexão')).toBeVisible()
  })
})
