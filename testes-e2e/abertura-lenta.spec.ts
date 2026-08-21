import { expect, test } from '@playwright/test'

import { esperarServiceWorker, instalarServidor, semearSessao } from './apoio'

/**
 * Quanto tempo leva até o formulário ficar utilizável, em conexão ruim.
 *
 * O critério de aceite 2 fala em três toques, e três toques depois de oito
 * segundos de carregamento não cumpre a 1.3 — registrar tem que ser mais rápido
 * do que mandar mensagem no grupo, e o cenário real é o posto com sinal ruim. O
 * número de toques mede a interface; este teste mede o que vem antes dela.
 *
 * "Utilizável" aqui é uma definição estreita e verificável: o campo de valor
 * existe, está visível e **aceita dígito**. Não é "a tela pintou": é o momento em
 * que a pessoa consegue começar a fazer o que veio fazer.
 *
 * ### Os dois cenários, e por que o segundo é o que importa
 *
 * A primeira abertura baixa o bundle. A segunda lê do precache do service
 * worker, e é ela que acontece no posto — o app já está instalado na tela
 * inicial. Medir só a primeira mediria o dia da instalação; medir só a segunda
 * esconderia um bundle que cresceu demais.
 *
 * Os limites são generosos de propósito. Isto é rede emulada em máquina
 * compartilhada, e o valor de um teste de tempo que falha por ruído é negativo:
 * ele passa a ser desligado. O que ele pega é regressão de ordem de grandeza —
 * alguém pôr uma espera de rede no caminho da primeira pintura, por exemplo.
 */

/** 3G ruim: ~400 kbit/s de descida e 400 ms de ida e volta. */
const REDE_RUIM = {
  offline: false,
  downloadThroughput: (400 * 1024) / 8,
  uploadThroughput: (400 * 1024) / 8,
  latency: 400,
}

const LIMITE_PRIMEIRA_ABERTURA_MS = 20_000
const LIMITE_ABERTURA_INSTALADA_MS = 6_000

test('mede o tempo até o formulário aceitar dígito, em rede ruim', async ({
  context,
  page,
}) => {
  await semearSessao(context)
  await instalarServidor(context)

  const cdp = await context.newCDPSession(page)
  await cdp.send('Network.enable')
  await cdp.send('Network.emulateNetworkConditions', REDE_RUIM)

  // Primeira abertura: tudo pela rede.
  const inicioFrio = Date.now()
  await page.goto('/')
  const campoFrio = await abrirFormulario(page)
  const tempoFrio = Date.now() - inicioFrio

  await expect(campoFrio).toBeEditable()
  await esperarServiceWorker(page)

  // Segunda abertura: service worker instalado, é o caso do posto.
  const inicioQuente = Date.now()
  await page.goto('/')
  const campoQuente = await abrirFormulario(page)
  const tempoQuente = Date.now() - inicioQuente

  await expect(campoQuente).toBeEditable()
  await campoQuente.fill('5000')
  await expect(campoQuente).toHaveValue('50,00')

  console.log(
    `tempo até o formulário aceitar dígito, em rede de ~400 kbit/s e 400 ms:\n` +
      `  primeira abertura (pela rede): ${tempoFrio} ms\n` +
      `  abertura instalada (precache): ${tempoQuente} ms`,
  )

  expect(tempoFrio).toBeLessThan(LIMITE_PRIMEIRA_ABERTURA_MS)
  expect(tempoQuente).toBeLessThan(LIMITE_ABERTURA_INSTALADA_MS)
})

/**
 * Abre o formulário e devolve o campo de valor.
 *
 * O caminho é o do critério de aceite 2: o botão de registrar e o campo com foco
 * automático. Nada de esperar por rede, `networkidle` nem tempo fixo — o que
 * conta é o campo estar lá.
 */
async function abrirFormulario(page: import('@playwright/test').Page) {
  // O (+) da tab bar, distinguido do botão do estado vazio pelo `aria-label`.
  await page.getByLabel('Registrar abastecimento').click()
  const campo = page.getByLabel('Valor')
  await campo.waitFor({ state: 'visible' })
  return campo
}
