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
 * para a rede de verdade, e o push falha com o host de teste que não existe.
 *
 * Então cada bloco isola o que ele consegue observar de verdade:
 *
 * - **drenar a fila** roda com service worker bloqueado, porque o que interessa
 *   é o app falando com o servidor, e o service worker não participa dessa
 *   decisão
 * - **abrir offline** roda com service worker ativo, porque é ele o assunto
 *
 * A divisão é uma restrição de ferramenta, não uma lacuna de cobertura: as duas
 * metades do critério 4 são exercitadas, cada uma no contexto em que ela é
 * observável. A 13.10 registra o detalhe.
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
   * O critério de aceite 4 inteiro, pelo gatilho que ele descreve.
   *
   * Este teste passou um tempo marcado como `fixme`, e vale registrar o que ele
   * de fato pegou, porque a leitura errada quase custou um defeito em produção.
   *
   * O sintoma era o registro ficar pendente para sempre depois de voltar a
   * conexão, e a suspeita da época era do harness. **Não era.** Era defeito de
   * verdade na 13.6: `sincronizar` deduplicava chamada concorrente devolvendo a
   * promessa em andamento e **descartando** o gatilho, então o `online` que
   * chegava enquanto a sincronização do salvamento ainda rodava — aquela cujo
   * push já havia falhado por rede — não produzia push nenhum. A camada de
   * unidade não via porque `sync.test.ts` exercita `empurrar` e `puxar` direto,
   * sem passar pelo compositor. Hoje há teste dedicado: `sync/gatilhos.test.ts`.
   *
   * Duas lições de teste que valem mais que o conserto:
   *
   * - **a asserção de ausência era vácua.** `toHaveCount(0)` logo depois de
   *   `page.reload()` passa na hora, porque a lista ainda não desenhou. O teste
   *   seguia direto para conferir o servidor antes de qualquer push ter rodado, e
   *   a falha aparecia num lugar que não era o do problema
   * - **o `reload` escondia o gatilho de verdade.** Reabrir é um dos quatro
   *   gatilhos da 13.6 e drenava a fila, o que mascarava o `online` quebrado
   *
   * Por isso agora a ordem é: primeiro o `online` sozinho, sem reabrir nada; e só
   * depois o `reload`, para a parte de não duplicar.
   */
  test('registra em modo avião, sincroniza ao voltar, e não duplica', async ({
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

    // A conexão volta e nada mais acontece: nenhuma reabertura, nenhum toque. O
    // único gatilho em jogo é o evento `online` da 13.6.
    servidor.ligarRede()
    await context.setOffline(false)

    // O indicador sumir aqui é o app tendo drenado a fila sozinho. A página é a
    // mesma desde o começo do teste, então esta asserção de ausência não tem como
    // ser vácua: o indicador está visível na linha acima.
    await expect(page.getByTitle('Ainda não sincronizado')).toHaveCount(0, {
      timeout: 20_000,
    })

    const noServidor = servidor.linhas('abastecimento')
    expect(noServidor).toHaveLength(1)
    expect(noServidor[0].valor_total).toBe('150.00')

    // Recarregar e sincronizar de novo não pode duplicar: o upsert é por id, e o
    // id nasceu no cliente (7.1). Reabrir também é gatilho (13.6), então este
    // trecho cobre os dois de uma vez.
    await page.reload()
    await expect(page.getByRole('navigation', { name: 'Navegação principal' })).toBeVisible()
    await expect(page.getByText('R$ 150,00').first()).toBeVisible()
    await page.waitForTimeout(2000)

    expect(servidor.linhas('abastecimento')).toHaveLength(1)
    await expect(page.getByTitle('Ainda não sincronizado')).toHaveCount(0)

    /**
     * O lado da tela de "não duplicar", no lugar certo de olhar.
     *
     * Contar `getByText('R$ 150,00')` na página inteira não serve, e a primeira
     * versão desta asserção caiu nisso: com um único registro no mês, o valor
     * aparece cinco vezes no dashboard — total do mês, quebra por veículo,
     * gráfico, linha recente. Nenhuma delas é duplicação de registro.
     *
     * Duplicação de registro é linha repetida na lista, então a asserção é sobre
     * as linhas do histórico (6.7), que são botões.
     */
    await page.getByRole('navigation', { name: 'Navegação principal' })
      .getByRole('button', { name: 'Histórico' })
      .click()

    const linhasDoHistorico = page.getByRole('button').filter({ hasText: 'R$ 150,00' })
    await expect(linhasDoHistorico).toHaveCount(1)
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
