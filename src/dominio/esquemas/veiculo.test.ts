import { describe, expect, it } from 'vitest'

import { anoEmSaoPaulo } from '@/dominio/data'
import { esquemaCorVeiculo } from '@/dominio/esquemas/enums'
import {
  anoMaximoDeVeiculo,
  coresLivres,
  esquemaEntradaDeVeiculo,
  esquemaVeiculo,
  precisaEscolherCombustivel,
  veiculoComAMesmaCor,
  veiculoEstaAtivo,
} from '@/dominio/esquemas/veiculo'

const ENTRADA_VALIDA = {
  apelido: 'Civic do pai',
  tipo: 'carro',
  cor: 'azul',
  combustiveis_aceitos: ['gasolina', 'etanol'],
  combustivel_padrao: 'gasolina',
  marca: 'Honda',
  modelo: 'Civic',
  ano: 2019,
  placa: 'RTA1B23',
}

const ENTIDADE_VALIDA = {
  ...ENTRADA_VALIDA,
  id: '20000000-0000-4000-8000-000000000001',
  casa_id: '00000000-0000-4000-8000-000000000001',
  arquivado_em: null,
  criado_em: '2026-05-30T13:00:00.000Z',
  atualizado_em: '2026-05-30T13:00:00.000Z',
}

/**
 * O teto de `ano` é a única fronteira da especificação que não está no banco
 * (13.5). Se este teste cair, não existe nenhuma outra rede embaixo dele.
 */
describe('teto de veiculo.ano', () => {
  it('aceita até o ano seguinte ao corrente', () => {
    const proximo = anoMaximoDeVeiculo()

    expect(proximo).toBe(anoEmSaoPaulo() + 1)
    expect(
      esquemaEntradaDeVeiculo.safeParse({ ...ENTRADA_VALIDA, ano: proximo })
        .success,
    ).toBe(true)
  })

  it('recusa dois anos à frente', () => {
    const resultado = esquemaEntradaDeVeiculo.safeParse({
      ...ENTRADA_VALIDA,
      ano: anoMaximoDeVeiculo() + 1,
    })

    expect(resultado.success).toBe(false)
  })

  it('recusa antes de 1950 e aceita nulo', () => {
    expect(
      esquemaEntradaDeVeiculo.safeParse({ ...ENTRADA_VALIDA, ano: 1949 }).success,
    ).toBe(false)
    expect(
      esquemaEntradaDeVeiculo.safeParse({ ...ENTRADA_VALIDA, ano: 1950 }).success,
    ).toBe(true)
    expect(
      esquemaEntradaDeVeiculo.safeParse({ ...ENTRADA_VALIDA, ano: null }).success,
    ).toBe(true)
  })

  it('na entidade, segue a faixa grosseira do banco', () => {
    // O espelho do banco precisa aceitar o que o banco aceita, senão uma linha
    // legítima não atravessa o pull.
    expect(
      esquemaVeiculo.safeParse({ ...ENTIDADE_VALIDA, ano: 2100 }).success,
    ).toBe(true)
    expect(
      esquemaVeiculo.safeParse({ ...ENTIDADE_VALIDA, ano: 2101 }).success,
    ).toBe(false)
  })
})

describe('combustíveis do veículo', () => {
  it('recusa padrão fora dos aceitos, apontando o campo do padrão', () => {
    const resultado = esquemaEntradaDeVeiculo.safeParse({
      ...ENTRADA_VALIDA,
      combustiveis_aceitos: ['gasolina', 'etanol'],
      combustivel_padrao: 'diesel',
    })

    expect(resultado.success).toBe(false)
    expect(resultado.error?.issues[0]?.path).toEqual(['combustivel_padrao'])
  })

  it('exige pelo menos um aceito e recusa repetido', () => {
    expect(
      esquemaEntradaDeVeiculo.safeParse({
        ...ENTRADA_VALIDA,
        combustiveis_aceitos: [],
        combustivel_padrao: 'gasolina',
      }).success,
    ).toBe(false)
    expect(
      esquemaEntradaDeVeiculo.safeParse({
        ...ENTRADA_VALIDA,
        combustiveis_aceitos: ['gasolina', 'gasolina'],
      }).success,
    ).toBe(false)
  })

  it('recusa combustível fora do enum da seção 4', () => {
    expect(
      esquemaEntradaDeVeiculo.safeParse({
        ...ENTRADA_VALIDA,
        combustiveis_aceitos: ['querosene'],
        combustivel_padrao: 'querosene',
      }).success,
    ).toBe(false)
  })
})

describe('esquemaVeiculo', () => {
  it('descarta meta_mensal, reservado para a v2', () => {
    const resultado = esquemaVeiculo.parse({
      ...ENTIDADE_VALIDA,
      meta_mensal: '500.00',
    })

    expect('meta_mensal' in resultado).toBe(false)
  })

  it('recusa apelido vazio e acima de 30 caracteres', () => {
    expect(
      esquemaVeiculo.safeParse({ ...ENTIDADE_VALIDA, apelido: '' }).success,
    ).toBe(false)
    expect(
      esquemaVeiculo.safeParse({ ...ENTIDADE_VALIDA, apelido: 'x'.repeat(31) })
        .success,
    ).toBe(false)
  })

  it('recusa cor fora da paleta fechada da 8.2', () => {
    expect(
      esquemaVeiculo.safeParse({ ...ENTIDADE_VALIDA, cor: 'laranja' }).success,
    ).toBe(false)
  })

  it('recusa id que não é uuid', () => {
    expect(esquemaVeiculo.safeParse({ ...ENTIDADE_VALIDA, id: '1' }).success).toBe(
      false,
    )
  })
})

describe('esquemaEntradaDeVeiculo', () => {
  it('apara espaço e transforma texto vazio em nulo', () => {
    const veiculo = esquemaEntradaDeVeiculo.parse({
      ...ENTRADA_VALIDA,
      apelido: '  Civic do pai  ',
      marca: '   ',
      placa: '',
    })

    expect(veiculo.apelido).toBe('Civic do pai')
    expect(veiculo.marca).toBeNull()
    expect(veiculo.placa).toBeNull()
  })
})

describe('predicados de veículo', () => {
  it('veículo arquivado não está ativo (5.8)', () => {
    const veiculo = esquemaVeiculo.parse(ENTIDADE_VALIDA)
    const arquivado = esquemaVeiculo.parse({
      ...ENTIDADE_VALIDA,
      arquivado_em: '2026-08-01T12:00:00.000Z',
    })

    expect(veiculoEstaAtivo(veiculo)).toBe(true)
    expect(veiculoEstaAtivo(arquivado)).toBe(false)
  })

  it('só veículo com dois ou mais combustíveis mostra o seletor (5.2)', () => {
    const flex = esquemaVeiculo.parse(ENTIDADE_VALIDA)
    const diesel = esquemaVeiculo.parse({
      ...ENTIDADE_VALIDA,
      combustiveis_aceitos: ['diesel'],
      combustivel_padrao: 'diesel',
    })

    expect(precisaEscolherCombustivel(flex)).toBe(true)
    expect(precisaEscolherCombustivel(diesel)).toBe(false)
  })
})

describe('cor única entre os ativos (4.3)', () => {
  const civic = esquemaVeiculo.parse(ENTIDADE_VALIDA)
  const outro = (id: string, cor: string, arquivado: string | null = null) =>
    esquemaVeiculo.parse({ ...ENTIDADE_VALIDA, id, cor, arquivado_em: arquivado })

  it('aponta o veículo que já usa a cor, para o aviso poder citá-lo', () => {
    const conflito = veiculoComAMesmaCor('azul', [civic])
    expect(conflito?.apelido).toBe('Civic do pai')
  })

  it('não vê conflito em cor livre nem em veículo arquivado', () => {
    expect(veiculoComAMesmaCor('verde', [civic])).toBeNull()
    expect(
      veiculoComAMesmaCor('roxo', [
        outro('20000000-0000-4000-8000-000000000002', 'roxo', '2026-08-01T12:00:00.000Z'),
      ]),
    ).toBeNull()
  })

  it('ignora o próprio veículo em edição', () => {
    expect(veiculoComAMesmaCor('azul', [civic], civic.id)).toBeNull()
  })

  it('para de avisar quando as oito cores estão em uso, que é a exceção da 4.3', () => {
    const frota = esquemaCorVeiculo.options.map((cor, indice) =>
      outro(`20000000-0000-4000-8000-00000000000${indice}`, cor),
    )

    // Com a paleta esgotada a regra deixa de valer, e é por isso que ela não é
    // constraint no banco: bloquearia o nono veículo.
    expect(veiculoComAMesmaCor('azul', frota)).toBeNull()
    expect(coresLivres(frota)).toEqual([])
  })

  it('lista as cores livres na ordem da paleta (8.2)', () => {
    expect(coresLivres([civic])).toEqual([
      'verde',
      'ambar',
      'vermelho',
      'roxo',
      'ciano',
      'rosa',
      'ardosia',
    ])
  })
})
