import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'

/**
 * Falha se as fixtures da frota aparecerem no bundle de produção.
 *
 * As fixtures existem para exercitar o dashboard em desenvolvimento e para os
 * testes, e são importadas por `dados/semear-dev.ts` dentro de um `import()`
 * dinâmico guardado por `import.meta.env.DEV`. O Vite substitui isso por `false`
 * em produção e o Rollup elimina o ramo morto, tirando o módulo do grafo.
 *
 * Isso funciona hoje. O que este script protege é o amanhã: basta alguém trocar
 * o `import()` por um `import` estático no topo, ou importar as fixtures de um
 * componente para "testar rápido", e três meses de dados fictícios da Casa dos
 * Moreno passam a viajar no bundle de todo mundo. É o tipo de regressão que
 * ninguém confere de novo à mão.
 */
/**
 * Marcas que só podem vir das fixtures.
 *
 * Nem "Casa dos Moreno" nem "Civic do pai" servem: são também os `placeholder`
 * dos formulários de casa e de veículo, e a primeira versão deste script acusou
 * exatamente isso — falso positivo que faria alguém desativar a verificação. Os
 * uuid determinísticos e os e-mails de exemplo não têm como aparecer na
 * interface.
 */
const MARCAS = [
  'leonardo@exemplo.com',
  'Onix da mãe',
  'Biz da Ana',
  'Posto do Zé',
  '20000000-0000-4000-8000-000000000001',
  '40000000-0000-4000-8000-000000000001',
]
const DIST = 'dist'

async function arquivos(diretorio) {
  const entradas = await readdir(diretorio, { withFileTypes: true })
  const caminhos = []
  for (const entrada of entradas) {
    const caminho = join(diretorio, entrada.name)
    if (entrada.isDirectory()) caminhos.push(...(await arquivos(caminho)))
    else if (/\.(js|css|html)$/.test(entrada.name)) caminhos.push(caminho)
  }
  return caminhos
}

const encontrados = []
for (const caminho of await arquivos(DIST)) {
  const conteudo = await readFile(caminho, 'utf8')
  for (const marca of MARCAS) {
    if (conteudo.includes(marca)) encontrados.push(`${caminho}: ${marca}`)
  }
}

if (encontrados.length > 0) {
  console.error('As fixtures entraram no bundle de produção:')
  for (const achado of encontrados) console.error(`  ${achado}`)
  console.error('\nElas só podem ser importadas por teste e pelo semeador de dev.')
  process.exit(1)
}

console.log('Bundle limpo: nenhuma fixture da frota em dist/.')
