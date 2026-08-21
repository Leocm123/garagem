import { base } from '@/dados/dexie'

/**
 * Popula a base local com a frota de exemplo, **só em desenvolvimento**.
 *
 * Serve para exercitar o dashboard sem depender de um mês inteiro de uso real:
 * as fixtures têm três meses de abastecimento, com parcial no meio, registro sem
 * odômetro, um veículo cujo consumo é `null` e um registro excluído.
 *
 * ### Como as fixtures ficam fora do bundle de produção
 *
 * O `import()` dinâmico está dentro de um `if (import.meta.env.DEV)`. O Vite
 * substitui essa expressão por `false` no build de produção, o Rollup elimina o
 * ramo morto, e com ele a única referência do grafo de produção ao módulo de
 * fixtures — que então não é emitido em chunk nenhum. Um `import` estático no
 * topo do arquivo não teria esse efeito: ele entraria no grafo antes de qualquer
 * eliminação de código morto.
 *
 * Os arquivos de teste também importam as fixtures, e isso não afeta o bundle:
 * eles não fazem parte do grafo da entrada do app.
 *
 * Há um `npm run build:conferir-bundle` que falha se algum nome das fixtures
 * aparecer em `dist/`, porque essa é a garantia que ninguém confere de novo à
 * mão depois.
 */
export async function semearFrotaDeExemplo(): Promise<void> {
  if (!import.meta.env.DEV) return

  const { FROTA } = await import('@/dominio/fixtures/frota')

  await base.transaction(
    'rw',
    [base.casa, base.usuario, base.veiculo, base.posto, base.abastecimento],
    async () => {
      // `bulkPut`, não `bulkAdd`: semear duas vezes não pode explodir.
      await base.casa.put(FROTA.casa)
      await base.usuario.bulkPut(FROTA.usuarios)
      await base.veiculo.bulkPut(FROTA.veiculos)
      await base.posto.bulkPut(FROTA.postos)
      await base.abastecimento.bulkPut(FROTA.abastecimentos)
    },
  )
}

/**
 * Tira da base local só o que o semeador colocou, deixando o dado real intacto.
 *
 * Os ids das fixtures são determinísticos e reconhecíveis, o que é justamente o
 * que permite desfazer sem apagar o resto. Nada aqui vai para o outbox: as
 * fixtures nunca foram do servidor e não devem subir.
 */
export async function limparFrotaDeExemplo(): Promise<void> {
  if (!import.meta.env.DEV) return

  const { FROTA } = await import('@/dominio/fixtures/frota')

  await base.transaction(
    'rw',
    [base.casa, base.usuario, base.veiculo, base.posto, base.abastecimento],
    async () => {
      await base.abastecimento.bulkDelete(FROTA.abastecimentos.map((linha) => linha.id))
      await base.posto.bulkDelete(FROTA.postos.map((linha) => linha.id))
      await base.veiculo.bulkDelete(FROTA.veiculos.map((linha) => linha.id))
      await base.usuario.bulkDelete(FROTA.usuarios.map((linha) => linha.id))
      await base.casa.delete(FROTA.casa.id)
    },
  )
}
