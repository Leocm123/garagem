import 'fake-indexeddb/auto'

import { beforeEach, describe, expect, it } from 'vitest'

import { base, limparBaseLocal, TABELAS_ESPELHADAS } from '@/dados/dexie'
import {
  criarAbastecimento,
  editarAbastecimento,
  excluirAbastecimento,
  type ContextoDeEscrita,
} from '@/dados/sync/escrita'
import { abastecimentoParaServidor } from '@/dados/sync/mapa'
import { esquecerSync } from '@/dados/sync/marcador'
import { puxar } from '@/dados/sync/pull'
import { empurrar } from '@/dados/sync/push'
import { criarServidorFalso, type ServidorFalso } from '@/dados/sync/servidor-falso'
import type { Abastecimento, EntradaDeAbastecimento } from '@/dominio'
import {
  ABASTECIMENTOS,
  CASA,
  ID_CASA,
  ID_CIVIC,
  ID_LEONARDO,
  ID_POSTO_SHELL,
  POSTOS,
  USUARIOS,
  VEICULOS,
} from '@/dominio/fixtures/frota'

/**
 * A camada de sync (13.6), exercitada contra o servidor em memória.
 *
 * O teste que mais importa é o do critério de aceite 4: registrar em modo
 * avião, voltar a conexão, sincronizar, e não duplicar. É o único
 * comportamento do projeto em que uma falha significa dado errado no bolso de
 * quatro pessoas em vez de tela feia.
 */

let sequencia = 0
let instante = Date.parse('2026-08-18T15:00:00.000Z')

const contexto = (): ContextoDeEscrita => ({
  casa_id: ID_CASA,
  usuario_id: ID_LEONARDO,
  agora: () => new Date((instante += 1000)),
  novoId: () => {
    sequencia += 1
    return `50000000-0000-4000-8000-${String(sequencia).padStart(12, '0')}`
  },
})

const ENTRADA: EntradaDeAbastecimento = {
  veiculo_id: ID_CIVIC,
  data: '2026-08-18',
  valor_total: 15_000,
  litros: 25_000,
  preco_litro: null,
  odometro: 85_600,
  tanque_cheio: true,
  posto_id: ID_POSTO_SHELL,
  combustivel: 'gasolina',
  pagante_id: ID_LEONARDO,
  observacao: null,
}

/** Semeia o servidor com a frota, já no formato que ele devolveria. */
function semearFrota(servidor: ServidorFalso): void {
  servidor.semear('casa', [CASA])
  servidor.semear('usuario', USUARIOS)
  servidor.semear('veiculo', VEICULOS)
  servidor.semear('posto', POSTOS)
  servidor.semear(
    'abastecimento',
    ABASTECIMENTOS.map((linha) => ({
      ...abastecimentoParaServidor(linha),
      atualizado_em: linha.atualizado_em,
    })),
  )
}

beforeEach(async () => {
  sequencia = 0
  instante = Date.parse('2026-08-18T15:00:00.000Z')
  await limparBaseLocal()
  esquecerSync(TABELAS_ESPELHADAS)
})

describe('escrita local (13.6)', () => {
  it('grava no Dexie e enfileira na mesma transação', async () => {
    const linha = await criarAbastecimento(ENTRADA, contexto())

    expect(await base.abastecimento.count()).toBe(1)
    expect(await base.outbox.count()).toBe(1)

    const operacao = (await base.outbox.toArray())[0]
    expect(operacao.tipo).toBe('upsert')
    expect(operacao.tabela).toBe('abastecimento')
    expect(operacao.payload.id).toBe(linha.id)
    expect(operacao.tentativas).toBe(0)
    expect(operacao.erro).toBeNull()
  })

  it('aplica a derivação da 5.1 antes de gravar', async () => {
    const linha = await criarAbastecimento(ENTRADA, contexto())

    // R$ 150,00 em 25 L dá R$ 6,000/L.
    expect(linha.preco_litro).toBe(6000)
    expect((await base.abastecimento.get(linha.id))?.preco_litro).toBe(6000)
  })

  it('gera o uuid no cliente, e o servidor nunca gera id (7.1)', async () => {
    const linha = await criarAbastecimento(ENTRADA, contexto())
    expect(linha.id).toMatch(/^[0-9a-f-]{36}$/)
  })

  it('editar antes do push substitui a operação, não acumula outra', async () => {
    const linha = await criarAbastecimento(ENTRADA, contexto())
    await editarAbastecimento(
      linha.id,
      { ...ENTRADA, valor_total: 20_000 },
      contexto(),
    )

    expect(await base.outbox.count()).toBe(1)
    const operacao = (await base.outbox.toArray())[0]
    expect(operacao.payload.valor_total).toBe('200.00')
  })

  it('excluir é soft delete, e passa pelo outbox como update', async () => {
    const linha = await criarAbastecimento(ENTRADA, contexto())
    const excluida = await excluirAbastecimento(linha.id, contexto())

    expect(excluida.deletado_em).not.toBeNull()
    expect(await base.abastecimento.count()).toBe(1)

    const operacao = (await base.outbox.toArray())[0]
    expect(operacao.tipo).toBe('upsert')
    expect(operacao.payload.deletado_em).toBe(excluida.deletado_em)
  })

  it('não deixa entrar linha inválida na base local', async () => {
    await expect(
      criarAbastecimento({ ...ENTRADA, valor_total: 0 }, contexto()),
    ).rejects.toThrow()
    expect(await base.abastecimento.count()).toBe(0)
    expect(await base.outbox.count()).toBe(0)
  })
})

describe('push (13.6)', () => {
  it('drena a fila e devolve o estado do servidor para a base local', async () => {
    const servidor = criarServidorFalso()
    const linha = await criarAbastecimento(ENTRADA, contexto())

    const resultado = await empurrar(servidor.cliente)

    expect(resultado).toEqual({
      enviadas: 1,
      comFalhaDeRegra: 0,
      interrompidoPorRede: false,
    })
    expect(await base.outbox.count()).toBe(0)
    expect(servidor.linhas('abastecimento')).toHaveLength(1)

    // O `atualizado_em` que fica na base local é o do servidor (13.5), não o
    // provisório do relógio do aparelho.
    const noServidor = servidor.linhas('abastecimento')[0]
    const local = await base.abastecimento.get(linha.id)
    expect(local?.atualizado_em).toBe(noServidor.atualizado_em)
    expect(local?.atualizado_em).not.toBe(linha.atualizado_em)
  })

  it('para o loop na falha de rede e mantém a fila (13.6)', async () => {
    const servidor = criarServidorFalso()
    await criarAbastecimento(ENTRADA, contexto())
    await criarAbastecimento({ ...ENTRADA, valor_total: 9_000 }, contexto())

    servidor.ficarOffline()
    const resultado = await empurrar(servidor.cliente)

    expect(resultado.interrompidoPorRede).toBe(true)
    expect(resultado.enviadas).toBe(0)
    expect(await base.outbox.count()).toBe(2)
    // Parou na primeira: insistir sem conexão só gastaria bateria.
    expect(servidor.contagem().upserts).toBe(1)

    const fila = await base.outbox.orderBy('criado_local_em').toArray()
    expect(fila[0].tentativas).toBe(1)
    expect(fila[1].tentativas).toBe(0)
    expect(fila[0].erro).toBeNull()
  })

  it('marca erro de regra na operação e segue para a próxima', async () => {
    const servidor = criarServidorFalso()
    const recusada = await criarAbastecimento(ENTRADA, contexto())
    await criarAbastecimento({ ...ENTRADA, valor_total: 9_000 }, contexto())

    servidor.recusarProximaEscrita('Veículo arquivado não aceita novo abastecimento (5.8)')
    const resultado = await empurrar(servidor.cliente)

    expect(resultado).toEqual({
      enviadas: 1,
      comFalhaDeRegra: 1,
      interrompidoPorRede: false,
    })
    expect(servidor.linhas('abastecimento')).toHaveLength(1)

    const fila = await base.outbox.toArray()
    expect(fila).toHaveLength(1)
    expect(fila[0].payload.id).toBe(recusada.id)
    expect(fila[0].erro).toContain('5.8')
  })

  it('nova edição limpa o erro da operação recusada', async () => {
    const servidor = criarServidorFalso()
    const linha = await criarAbastecimento(ENTRADA, contexto())

    servidor.recusarProximaEscrita('recusa qualquer')
    await empurrar(servidor.cliente)
    expect((await base.outbox.toArray())[0].erro).not.toBeNull()

    await editarAbastecimento(linha.id, { ...ENTRADA, odometro: 85_700 }, contexto())
    expect((await base.outbox.toArray())[0].erro).toBeNull()
  })
})

describe('o critério de aceite 4: offline, online, sem duplicar', () => {
  it('registra em modo avião, sincroniza ao voltar, e não duplica', async () => {
    const servidor = criarServidorFalso()
    servidor.ficarOffline()

    const primeiro = await criarAbastecimento(ENTRADA, contexto())
    const segundo = await criarAbastecimento(
      { ...ENTRADA, data: '2026-08-19', valor_total: 8_000, odometro: 85_900 },
      contexto(),
    )

    // Modo avião: a interface já mostra os dois, e o servidor não sabe de nada.
    expect(await base.abastecimento.count()).toBe(2)
    await empurrar(servidor.cliente)
    expect(servidor.linhas('abastecimento')).toHaveLength(0)
    expect(await base.outbox.count()).toBe(2)

    servidor.voltarOnline()
    const resultado = await empurrar(servidor.cliente)

    expect(resultado.enviadas).toBe(2)
    expect(await base.outbox.count()).toBe(0)
    expect(servidor.linhas('abastecimento').map((linha) => linha.id).sort()).toEqual(
      [primeiro.id, segundo.id].sort(),
    )

    // Sincronizar de novo não manda nada e não duplica: a fila está vazia e o
    // upsert é por id.
    const upsertsAntes = servidor.contagem().upserts
    await empurrar(servidor.cliente)
    await puxar(servidor.cliente)

    expect(servidor.contagem().upserts).toBe(upsertsAntes)
    expect(servidor.linhas('abastecimento')).toHaveLength(2)
    expect(await base.abastecimento.count()).toBe(2)
  })

  it('reenviar a mesma operação duas vezes não duplica (upsert por id)', async () => {
    const servidor = criarServidorFalso()
    const linha = await criarAbastecimento(ENTRADA, contexto())
    const operacao = (await base.outbox.toArray())[0]

    await empurrar(servidor.cliente)
    // Simula o pior caso: a resposta se perdeu, a operação voltou para a fila e
    // o push rodou de novo.
    await base.outbox.add(operacao)
    await empurrar(servidor.cliente)

    expect(servidor.contagem().upserts).toBe(2)
    expect(servidor.linhas('abastecimento')).toHaveLength(1)
    expect(await base.abastecimento.count()).toBe(1)
    expect(await base.abastecimento.get(linha.id)).toBeDefined()
  })
})

describe('pull (13.6)', () => {
  it('traz a frota inteira na primeira sincronização', async () => {
    const servidor = criarServidorFalso()
    semearFrota(servidor)

    const resultado = await puxar(servidor.cliente)

    expect(resultado.ilegiveis).toBe(0)
    expect(resultado.interrompidoPorRede).toBe(false)
    expect(await base.casa.count()).toBe(1)
    expect(await base.usuario.count()).toBe(USUARIOS.length)
    expect(await base.veiculo.count()).toBe(VEICULOS.length)
    expect(await base.posto.count()).toBe(POSTOS.length)
    expect(await base.abastecimento.count()).toBe(ABASTECIMENTOS.length)
  })

  it('espelha o registro excluído, e não o esconde do espelho', async () => {
    const servidor = criarServidorFalso()
    semearFrota(servidor)
    await puxar(servidor.cliente)

    const excluidos = await base.abastecimento
      .filter((linha) => linha.deletado_em !== null)
      .toArray()

    // O espelho é fiel ao servidor (13.6). Quem esconde o excluído da tela é a
    // consulta, pela 5.7, e é o que permite o soft delete chegar nos outros
    // aparelhos.
    expect(excluidos).toHaveLength(1)
  })

  it('é incremental: a segunda passada não traz nada', async () => {
    const servidor = criarServidorFalso()
    semearFrota(servidor)

    await puxar(servidor.cliente)
    const segunda = await puxar(servidor.cliente)

    expect(segunda.recebidas).toBe(0)
    expect(segunda.aplicadas).toBe(0)
  })

  it('traz o que mudou depois do último sync', async () => {
    const servidor = criarServidorFalso()
    semearFrota(servidor)
    await puxar(servidor.cliente)

    // Outra pessoa da casa edita um registro.
    const alvo = ABASTECIMENTOS[0]
    await servidor.cliente
      .from('abastecimento')
      .upsert(
        { ...abastecimentoParaServidor(alvo), valor_total: '300.00' },
        { onConflict: 'id' },
      )
      .select()

    const resultado = await puxar(servidor.cliente)

    expect(resultado.recebidas).toBe(1)
    expect(resultado.aplicadas).toBe(1)
    expect((await base.abastecimento.get(alvo.id))?.valor_total).toBe(30_000)
  })

  it('mantém um marcador por tabela, senão perde linha', async () => {
    const servidor = criarServidorFalso()
    servidor.semear('posto', [
      { ...POSTOS[0], atualizado_em: '2026-08-20T10:00:00.000Z' },
    ])
    servidor.semear('abastecimento', [
      {
        ...abastecimentoParaServidor(ABASTECIMENTOS[0]),
        atualizado_em: '2026-08-20T18:00:00.000Z',
      },
    ])

    await puxar(servidor.cliente)
    expect(await base.posto.count()).toBe(1)

    // Posto novo com timestamp entre os dois. Com um marcador global, a próxima
    // sincronização pediria posto a partir das 18:00 e esta linha nunca
    // apareceria — perda silenciosa, não lentidão.
    servidor.semear('posto', [
      {
        ...POSTOS[1],
        atualizado_em: '2026-08-20T12:00:00.000Z',
      },
    ])

    const resultado = await puxar(servidor.cliente)

    expect(resultado.aplicadas).toBe(1)
    expect(await base.posto.count()).toBe(2)
  })

  it('conta linha ilegível em vez de travar a sincronização', async () => {
    const servidor = criarServidorFalso()
    semearFrota(servidor)
    servidor.semear('posto', [
      { id: 'não é uuid', atualizado_em: '2026-08-20T19:00:00.000Z' },
    ])

    const resultado = await puxar(servidor.cliente)

    expect(resultado.ilegiveis).toBe(1)
    expect(resultado.interrompidoPorRede).toBe(false)
    // O resto passou: uma linha estranha não derruba o espelho inteiro.
    expect(await base.abastecimento.count()).toBe(ABASTECIMENTOS.length)
  })

  it('devolve interrompido quando não há conexão', async () => {
    const servidor = criarServidorFalso()
    semearFrota(servidor)
    servidor.ficarOffline()

    const resultado = await puxar(servidor.cliente)

    expect(resultado.interrompidoPorRede).toBe(true)
    expect(await base.abastecimento.count()).toBe(0)
  })
})

describe('resolução de conflito (7.2)', () => {
  async function gravarLocal(linha: Abastecimento): Promise<void> {
    await base.abastecimento.put(linha)
  }

  it('last-write-wins: versão mais antiga do servidor não sobrescreve', async () => {
    const servidor = criarServidorFalso()
    const alvo = ABASTECIMENTOS[0]

    await gravarLocal({
      ...alvo,
      valor_total: 99_900,
      atualizado_em: '2026-12-31T00:00:00.000Z',
    })
    servidor.semear('abastecimento', [
      { ...abastecimentoParaServidor(alvo), atualizado_em: alvo.atualizado_em },
    ])

    const resultado = await puxar(servidor.cliente)

    expect(resultado.recebidas).toBe(1)
    expect(resultado.aplicadas).toBe(0)
    expect((await base.abastecimento.get(alvo.id))?.valor_total).toBe(99_900)
  })

  it('exclusão vence atualização, independente do timestamp', async () => {
    const servidor = criarServidorFalso()
    const alvo = ABASTECIMENTOS[0]

    await gravarLocal({
      ...alvo,
      deletado_em: '2026-08-19T10:00:00.000Z',
      atualizado_em: '2026-08-19T10:00:00.000Z',
    })
    servidor.semear('abastecimento', [
      {
        ...abastecimentoParaServidor({ ...alvo, deletado_em: null }),
        atualizado_em: '2026-12-31T00:00:00.000Z',
      },
    ])

    const resultado = await puxar(servidor.cliente)

    // O servidor tem versão mais nova, e ainda assim o registro não ressuscita:
    // o total do mês não pode voltar a contar algo que já foi apagado.
    expect(resultado.aplicadas).toBe(0)
    expect((await base.abastecimento.get(alvo.id))?.deletado_em).toBe(
      '2026-08-19T10:00:00.000Z',
    )
  })

  it('edição local pendente não é sobrescrita pelo pull', async () => {
    const servidor = criarServidorFalso()
    const linha = await criarAbastecimento(ENTRADA, contexto())

    servidor.semear('abastecimento', [
      {
        ...abastecimentoParaServidor({ ...linha, valor_total: 111 }),
        atualizado_em: '2026-12-31T00:00:00.000Z',
      },
    ])

    const resultado = await puxar(servidor.cliente)

    expect(resultado.aplicadas).toBe(0)
    expect((await base.abastecimento.get(linha.id))?.valor_total).toBe(15_000)

    // E depois do push, o empate se resolve pela linha que o servidor devolve.
    await empurrar(servidor.cliente)
    expect((await base.abastecimento.get(linha.id))?.valor_total).toBe(15_000)
    expect(await base.outbox.count()).toBe(0)
  })
})
