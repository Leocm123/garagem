import { describe, expect, it } from 'vitest'

import { hojeEmSaoPaulo } from '@/dominio/data'
import {
  abastecimentoEstaAtivo,
  esquemaAbastecimento,
  esquemaEntradaDeAbastecimento,
  LIMITES_DE_ABASTECIMENTO,
  podeAlterarAbastecimento,
} from '@/dominio/esquemas/abastecimento'

const UM_DIA = 24 * 60 * 60 * 1000

const ENTRADA_VALIDA = {
  veiculo_id: '20000000-0000-4000-8000-000000000001',
  data: '2026-08-16',
  valor_total: 17967,
  litros: 30000,
  preco_litro: 5989,
  odometro: 85510,
  tanque_cheio: true,
  posto_id: '30000000-0000-4000-8000-000000000001',
  combustivel: 'gasolina',
  pagante_id: '10000000-0000-4000-8000-000000000002',
  observacao: null,
}

const ENTIDADE_VALIDA = {
  ...ENTRADA_VALIDA,
  id: '40000000-0000-4000-8000-000000000006',
  casa_id: '00000000-0000-4000-8000-000000000001',
  registrado_por_id: '10000000-0000-4000-8000-000000000002',
  criado_em: '2026-08-16T21:40:00.000Z',
  atualizado_em: '2026-08-16T21:40:00.000Z',
  deletado_em: null,
}

describe('unidades inteiras do abastecimento (4.5)', () => {
  it('recusa fração em qualquer campo numérico', () => {
    const fracionarios = [
      { valor_total: 179.67 },
      { litros: 30.5 },
      { preco_litro: 5.989 },
      { odometro: 85510.5 },
    ]

    for (const campo of fracionarios) {
      expect(
        esquemaAbastecimento.safeParse({ ...ENTIDADE_VALIDA, ...campo }).success,
      ).toBe(false)
    }
  })

  it('exige valor maior que zero e respeita o teto do numeric(10,2)', () => {
    expect(
      esquemaAbastecimento.safeParse({ ...ENTIDADE_VALIDA, valor_total: 0 }).success,
    ).toBe(false)
    expect(
      esquemaAbastecimento.safeParse({
        ...ENTIDADE_VALIDA,
        valor_total: LIMITES_DE_ABASTECIMENTO.valor_total.maximo,
      }).success,
    ).toBe(true)
    expect(
      esquemaAbastecimento.safeParse({
        ...ENTIDADE_VALIDA,
        valor_total: LIMITES_DE_ABASTECIMENTO.valor_total.maximo + 1,
      }).success,
    ).toBe(false)
  })

  it('aceita litros e preço nulos, mas não zero', () => {
    expect(
      esquemaAbastecimento.safeParse({
        ...ENTIDADE_VALIDA,
        litros: null,
        preco_litro: null,
      }).success,
    ).toBe(true)
    expect(
      esquemaAbastecimento.safeParse({ ...ENTIDADE_VALIDA, litros: 0 }).success,
    ).toBe(false)
    expect(
      esquemaAbastecimento.safeParse({ ...ENTIDADE_VALIDA, preco_litro: 0 })
        .success,
    ).toBe(false)
  })

  it('aceita odômetro zero, que é um valor legítimo', () => {
    expect(
      esquemaAbastecimento.safeParse({ ...ENTIDADE_VALIDA, odometro: 0 }).success,
    ).toBe(true)
    expect(
      esquemaAbastecimento.safeParse({ ...ENTIDADE_VALIDA, odometro: -1 }).success,
    ).toBe(false)
  })

  it('recusa observação acima de 280 caracteres', () => {
    expect(
      esquemaAbastecimento.safeParse({
        ...ENTIDADE_VALIDA,
        observacao: 'x'.repeat(281),
      }).success,
    ).toBe(false)
  })
})

describe('data do abastecimento (5.6)', () => {
  it('a entidade aceita qualquer data válida, inclusive futura', () => {
    // O espelho do servidor não pode recusar linha: se o relógio de alguém
    // gravou data adiantada, o registro ainda tem que atravessar o pull.
    const amanha = hojeEmSaoPaulo(new Date(Date.now() + UM_DIA))

    expect(
      esquemaAbastecimento.safeParse({ ...ENTIDADE_VALIDA, data: amanha }).success,
    ).toBe(true)
  })

  it('a entrada bloqueia data futura e aceita hoje e retroativa', () => {
    const hoje = hojeEmSaoPaulo()
    const amanha = hojeEmSaoPaulo(new Date(Date.now() + UM_DIA))

    expect(
      esquemaEntradaDeAbastecimento.safeParse({ ...ENTRADA_VALIDA, data: amanha })
        .success,
    ).toBe(false)
    expect(
      esquemaEntradaDeAbastecimento.safeParse({ ...ENTRADA_VALIDA, data: hoje })
        .success,
    ).toBe(true)
    expect(
      esquemaEntradaDeAbastecimento.safeParse({
        ...ENTRADA_VALIDA,
        data: '2020-01-01',
      }).success,
    ).toBe(true)
  })
})

describe('esquemaEntradaDeAbastecimento', () => {
  it('não deixa o formulário escolher autor nem casa', () => {
    const resultado = esquemaEntradaDeAbastecimento.parse({
      ...ENTRADA_VALIDA,
      casa_id: '00000000-0000-4000-8000-000000000009',
      registrado_por_id: '10000000-0000-4000-8000-000000000009',
    })

    expect('casa_id' in resultado).toBe(false)
    expect('registrado_por_id' in resultado).toBe(false)
  })

  it('transforma observação em branco em nulo', () => {
    const resultado = esquemaEntradaDeAbastecimento.parse({
      ...ENTRADA_VALIDA,
      observacao: '   ',
    })

    expect(resultado.observacao).toBeNull()
  })

  it('aceita o registro mínimo da 6.5: veículo, data e valor', () => {
    const resultado = esquemaEntradaDeAbastecimento.safeParse({
      veiculo_id: ENTRADA_VALIDA.veiculo_id,
      data: '2026-08-16',
      valor_total: 10000,
      litros: null,
      preco_litro: null,
      odometro: null,
      tanque_cheio: false,
      posto_id: null,
      combustivel: null,
      pagante_id: ENTRADA_VALIDA.pagante_id,
      observacao: null,
    })

    expect(resultado.success).toBe(true)
  })
})

describe('permissão de alteração (5.7)', () => {
  const abastecimento = { registrado_por_id: '10000000-0000-4000-8000-000000000002' }

  it('o autor pode', () => {
    expect(
      podeAlterarAbastecimento(abastecimento, {
        id: '10000000-0000-4000-8000-000000000002',
        papel: 'membro',
      }),
    ).toBe(true)
  })

  it('outro membro não pode', () => {
    expect(
      podeAlterarAbastecimento(abastecimento, {
        id: '10000000-0000-4000-8000-000000000003',
        papel: 'membro',
      }),
    ).toBe(false)
  })

  it('qualquer admin pode', () => {
    expect(
      podeAlterarAbastecimento(abastecimento, {
        id: '10000000-0000-4000-8000-000000000001',
        papel: 'admin',
      }),
    ).toBe(true)
  })
})

describe('soft delete (5.7)', () => {
  it('registro com deletado_em não está ativo', () => {
    expect(abastecimentoEstaAtivo({ deletado_em: null })).toBe(true)
    expect(
      abastecimentoEstaAtivo({ deletado_em: '2026-08-16T22:00:00.000Z' }),
    ).toBe(false)
  })
})
