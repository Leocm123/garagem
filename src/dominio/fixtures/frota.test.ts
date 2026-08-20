import { describe, expect, it } from 'vitest'

import { consumoMedio } from '@/dominio/consumo'
import { custoPorKm, somarValores } from '@/dominio/custo'
import { derivar } from '@/dominio/derivacao'
import { esquemaAbastecimento } from '@/dominio/esquemas/abastecimento'
import { esquemaCasa } from '@/dominio/esquemas/casa'
import { esquemaPosto } from '@/dominio/esquemas/posto'
import { esquemaUsuario } from '@/dominio/esquemas/usuario'
import { esquemaVeiculo } from '@/dominio/esquemas/veiculo'
import {
  formatarConsumo,
  formatarCustoPorKm,
  formatarMoeda,
  formatarVariacaoMensal,
} from '@/dominio/formato'
import {
  abastecimentosDoVeiculo,
  ABASTECIMENTOS,
  ABASTECIMENTOS_ATIVOS,
  CASA,
  ID_CIVIC,
  ID_HILUX,
  ID_MOTO,
  ID_ONIX,
  POSTOS,
  USUARIOS,
  VEICULOS,
} from '@/dominio/fixtures/frota'

/**
 * As fixtures são reusadas pelas fases seguintes para popular tela e para o
 * teste de sync, então elas próprias precisam de teste: fixture que não passa
 * no schema da entidade viraria bug de tela três fases depois, num lugar onde
 * ninguém procuraria.
 */
describe('as fixtures são dados válidos do modelo da seção 4', () => {
  it('casa, usuários, veículos e postos passam no schema da entidade', () => {
    expect(() => esquemaCasa.parse(CASA)).not.toThrow()
    for (const usuario of USUARIOS) expect(() => esquemaUsuario.parse(usuario)).not.toThrow()
    for (const veiculo of VEICULOS) expect(() => esquemaVeiculo.parse(veiculo)).not.toThrow()
    for (const posto of POSTOS) expect(() => esquemaPosto.parse(posto)).not.toThrow()
  })

  it('todo abastecimento passa no schema da entidade', () => {
    for (const linha of ABASTECIMENTOS) {
      expect(() => esquemaAbastecimento.parse(linha), linha.id).not.toThrow()
    }
  })

  it('todo id de abastecimento é único', () => {
    const ids = new Set(ABASTECIMENTOS.map((linha) => linha.id))
    expect(ids.size).toBe(ABASTECIMENTOS.length)
  })

  it('todo preco_litro é exatamente o que a 5.1 deriva do valor e dos litros', () => {
    for (const linha of ABASTECIMENTOS) {
      const derivado = derivar({
        valor_total: linha.valor_total,
        litros: linha.litros,
        preco_litro: null,
      })

      expect(linha.preco_litro, linha.id).toBe(derivado.preco_litro)
    }
  })

  it('todo abastecimento aponta para a casa, o veículo e as pessoas da frota', () => {
    const veiculos = new Set(VEICULOS.map((veiculo) => veiculo.id))
    const pessoas = new Set(USUARIOS.map((usuario) => usuario.id))
    const postos = new Set(POSTOS.map((posto) => posto.id))

    for (const linha of ABASTECIMENTOS) {
      expect(linha.casa_id).toBe(CASA.id)
      expect(veiculos.has(linha.veiculo_id), linha.id).toBe(true)
      expect(pessoas.has(linha.registrado_por_id), linha.id).toBe(true)
      expect(pessoas.has(linha.pagante_id), linha.id).toBe(true)
      if (linha.posto_id !== null) expect(postos.has(linha.posto_id), linha.id).toBe(true)
    }
  })

  it('todo combustível registrado é aceito pelo veículo (5.2)', () => {
    for (const linha of ABASTECIMENTOS) {
      const veiculo = VEICULOS.find((item) => item.id === linha.veiculo_id)
      if (linha.combustivel === null || veiculo === undefined) continue

      expect(veiculo.combustiveis_aceitos, linha.id).toContain(linha.combustivel)
    }
  })

  it('nenhuma data é futura (5.6)', () => {
    for (const linha of ABASTECIMENTOS) {
      expect(linha.data <= '2026-08-20', linha.id).toBe(true)
    }
  })

  it('separa o conjunto completo do conjunto ativo (5.7)', () => {
    expect(ABASTECIMENTOS).toHaveLength(17)
    expect(ABASTECIMENTOS_ATIVOS).toHaveLength(16)
    expect(
      ABASTECIMENTOS_ATIVOS.every((linha) => linha.deletado_em === null),
    ).toBe(true)
  })

  it('a frota tem um flex, um gasolina, um diesel e uma moto', () => {
    expect(VEICULOS.map((veiculo) => veiculo.combustiveis_aceitos)).toEqual([
      ['gasolina', 'etanol'],
      ['gasolina'],
      ['diesel'],
      ['gasolina'],
    ])
    expect(VEICULOS.filter((veiculo) => veiculo.tipo === 'moto')).toHaveLength(1)
  })

  it('nenhuma cor de veículo se repete, que é a regra de conveniência da 4.3', () => {
    const cores = new Set(VEICULOS.map((veiculo) => veiculo.cor))
    expect(cores.size).toBe(VEICULOS.length)
  })
})

/**
 * Os números abaixo foram conferidos à mão antes de virarem asserção. São a
 * regressão de ponta a ponta do domínio: se um fator, um arredondamento ou uma
 * regra de intervalo mudar, é aqui que aparece.
 */
describe('métricas da frota', () => {
  it('Civic: consumo aproximado, por causa do parcial e do registro sem odômetro', () => {
    const consumo = consumoMedio(abastecimentosDoVeiculo(ID_CIVIC))

    // 1390 km em 117,6 L, somando os três intervalos.
    expect(consumo).toEqual({ valor: 11820, aproximado: true })
    expect(formatarConsumo(consumo?.valor ?? 0)).toBe('11,8 km/L')
  })

  it('Onix: um intervalo válido, e o outro descartado por falta de litros', () => {
    const consumo = consumoMedio(abastecimentosDoVeiculo(ID_ONIX))

    // 470 km em 36 L. O intervalo 42480 → 42950 cai porque o registro de
    // 01/08 tem só valor.
    expect(consumo).toEqual({ valor: 13056, aproximado: false })
  })

  it('Hilux: dois intervalos exatos, sem aproximação', () => {
    const consumo = consumoMedio(abastecimentosDoVeiculo(ID_HILUX))

    // 1300 km em 143,5 L.
    expect(consumo).toEqual({ valor: 9059, aproximado: false })
    expect(formatarConsumo(consumo?.valor ?? 0)).toBe('9,1 km/L')
  })

  it('Moto: um cheio só, então o consumo não existe (12.6)', () => {
    expect(consumoMedio(abastecimentosDoVeiculo(ID_MOTO))).toBeNull()
  })

  it('custo por km sai para todos, porque todos têm dois odômetros', () => {
    expect(custoPorKm(abastecimentosDoVeiculo(ID_CIVIC))).toBe(661)
    expect(custoPorKm(abastecimentosDoVeiculo(ID_MOTO))).toBe(297)
    expect(formatarCustoPorKm(661)).toBe('R$ 0,66/km')
  })

  it('o registro excluído não entra em total nenhum (5.7)', () => {
    const comExcluido = somarValores(
      ABASTECIMENTOS.filter((linha) => linha.veiculo_id === ID_ONIX),
    )
    const semExcluido = somarValores(abastecimentosDoVeiculo(ID_ONIX))

    expect(comExcluido - semExcluido).toBe(11898)
    expect(semExcluido).toBe(74494)
  })

  it('fecha o mês de agosto e a variação contra julho, como a 6.4 exibe', () => {
    const doMes = (mes: string) =>
      ABASTECIMENTOS_ATIVOS.filter((linha) => linha.data.startsWith(mes))

    const agosto = somarValores(doMes('2026-08'))
    const julho = somarValores(doMes('2026-07'))

    expect(agosto).toBe(103_361)
    expect(julho).toBe(97_250)
    expect(formatarMoeda(agosto)).toBe('R$ 1.033,61')
    expect(formatarVariacaoMensal(agosto, julho)).toBe('+6%')
  })
})
