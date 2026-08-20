import { describe, expect, it } from 'vitest'

import { consumoMedio, intervalosDeConsumo } from '@/dominio/consumo'
import { cheio, parcial, registro } from '@/dominio/registros-de-teste'

/**
 * Regra 5.3. Os casos de ausência de dado são tão importantes quanto os de
 * cálculo: a 5.3 e a 6.4 mandam o bloco não aparecer, e é `null` que faz isso
 * acontecer sem depender de quem escreve a tela.
 */
describe('consumoMedio', () => {
  it('calcula o intervalo simples entre dois cheios com odômetro', () => {
    const resultado = consumoMedio([
      cheio('2026-06-05', 84120, 41732),
      cheio('2026-06-20', 84480, 30500),
    ])

    // 360 km com os 30,5 L que fecham o intervalo: 11,803 km/L.
    expect(resultado).toEqual({ valor: 11803, aproximado: false })
  })

  it('usa os litros do abastecimento que fecha, não do que abre', () => {
    const resultado = consumoMedio([
      cheio('2026-06-05', 10000, 50000),
      cheio('2026-06-20', 10400, 40000),
    ])

    // 400 km / 40 L = 10 km/L. Com os litros da abertura daria 8 km/L.
    expect(resultado).toEqual({ valor: 10000, aproximado: false })
  })

  it('com um parcial no meio, soma os litros e marca como aproximado', () => {
    const resultado = consumoMedio([
      cheio('2026-06-20', 84480, 30500),
      parcial('2026-07-04', 84690, 20000),
      cheio('2026-07-18', 84980, 22100),
    ])

    // 500 km com 20 L + 22,1 L = 42,1 L.
    expect(resultado).toEqual({ valor: 11876, aproximado: true })
  })

  it('com dois parciais no meio, soma os três e segue aproximado', () => {
    const resultado = consumoMedio([
      cheio('2026-06-20', 84480, 30500),
      parcial('2026-06-28', 84600, 10000),
      parcial('2026-07-04', 84690, 10000),
      cheio('2026-07-18', 84980, 22100),
    ])

    // Os mesmos 500 km e os mesmos 42,1 L do caso anterior, agora repartidos
    // em dois parciais: o resultado tem que ser idêntico.
    expect(resultado).toEqual({ valor: 11876, aproximado: true })
  })

  it('trata cheio sem odômetro como parcial, sem perder o intervalo', () => {
    const resultado = consumoMedio([
      cheio('2026-06-20', 84480, 30500),
      cheio('2026-07-04', null, 20000),
      cheio('2026-07-18', 84980, 22100),
    ])

    expect(resultado).toEqual({ valor: 11876, aproximado: true })
  })

  it('devolve null com apenas um tanque cheio', () => {
    expect(
      consumoMedio([
        cheio('2026-06-05', 84120, 41732),
        parcial('2026-06-20', 84480, 30500),
        parcial('2026-07-04', 84690, 20000),
      ]),
    ).toBeNull()
  })

  it('devolve null com dois cheios se um está sem odômetro', () => {
    expect(
      consumoMedio([
        cheio('2026-06-05', 84120, 41732),
        cheio('2026-06-20', null, 30500),
      ]),
    ).toBeNull()
  })

  it('devolve null sem nenhum registro', () => {
    expect(consumoMedio([])).toBeNull()
  })

  it('devolve null quando o cheio que fecha está sem litros', () => {
    expect(
      consumoMedio([
        cheio('2026-06-05', 84120, 41732),
        cheio('2026-06-20', 84480, null),
      ]),
    ).toBeNull()
  })

  it('descarta o intervalo em que um parcial está sem litros', () => {
    const resultado = consumoMedio([
      cheio('2026-06-05', 84120, 41732),
      cheio('2026-06-20', 84480, 30500),
      parcial('2026-08-01', null, null),
      cheio('2026-08-14', 84980, 34500),
    ])

    // Sobrevive só o primeiro intervalo. Se o segundo entrasse com os litros
    // que tem, o consumo sairia alto para cima.
    expect(resultado).toEqual({ valor: 11803, aproximado: false })
  })

  it('não deixa odômetro regressivo virar âncora nem inventar distância', () => {
    const registros = [
      cheio('2026-06-05', 84120, 41732),
      cheio('2026-06-20', 84480, 30500),
      cheio('2026-07-04', 80000, 30000), // digitação errada, que a 5.5 salva
      cheio('2026-07-18', 84980, 22100),
    ]

    // O cheio de 80000 não fecha o intervalo aberto em 84480 nem abre um novo.
    // Quem fecha é o de 84980, contra 84480, somando os litros do registro
    // errado: 500 km com 30 L + 22,1 L. Se 80000 tivesse virado âncora, o
    // intervalo seguinte teria 4980 km inventados e o veículo apareceria com
    // consumo de mais de 100 km/L.
    expect(intervalosDeConsumo(registros)).toHaveLength(2)
    expect(consumoMedio(registros)).toEqual({ valor: 10412, aproximado: true })
  })

  it('re-ancora no cheio que fechou, mesmo com o intervalo descartado', () => {
    const intervalos = intervalosDeConsumo([
      cheio('2026-06-05', 84120, 41732),
      cheio('2026-06-20', 84480, 30500),
      parcial('2026-08-01', null, null), // sem litros: descarta o intervalo
      cheio('2026-08-14', 84980, 34500),
      cheio('2026-08-28', 85510, 30000),
    ])

    // O registro sem litros derruba só o intervalo dele. O cheio de 84980
    // abre o seguinte normalmente, porque o problema não estava nele.
    expect(intervalos.map((intervalo) => intervalo.distancia)).toEqual([360, 530])
  })

  it('devolve null quando dois cheios seguidos estão no mesmo odômetro', () => {
    expect(
      consumoMedio([
        cheio('2026-06-05', 84120, 41732),
        cheio('2026-06-20', 84120, 30500),
      ]),
    ).toBeNull()
  })

  it('pondera por litro em vez de tirar média simples dos intervalos', () => {
    const resultado = consumoMedio([
      cheio('2026-06-05', 0, 10000),
      cheio('2026-06-20', 100, 10000), // 10 km/L com 10 L
      cheio('2026-07-05', 900, 40000), // 20 km/L com 40 L
    ])

    // Média simples daria 15 km/L. A ponderada é 900 km / 50 L = 18 km/L,
    // que é o que a 5.3 pede.
    expect(resultado).toEqual({ valor: 18000, aproximado: false })
  })

  it('não deixa um intervalo aproximado esconder o flag da média', () => {
    const resultado = consumoMedio([
      cheio('2026-06-05', 0, 10000),
      cheio('2026-06-20', 100, 10000),
      parcial('2026-06-25', 500, 20000),
      cheio('2026-07-05', 900, 20000),
    ])

    expect(resultado?.aproximado).toBe(true)
  })

  it('ignora a ordem em que os registros chegam', () => {
    const embaralhado = consumoMedio([
      cheio('2026-07-18', 84980, 22100),
      cheio('2026-06-20', 84480, 30500),
      parcial('2026-07-04', 84690, 20000),
    ])

    expect(embaralhado).toEqual({ valor: 11876, aproximado: true })
  })

  it('desempata dois registros do mesmo dia pela ordem de criação', () => {
    const primeiro = registro({
      data: '2026-06-20',
      criado_em: '2026-06-20T10:00:00.000Z',
      odometro: 84480,
      litros: 30500,
      tanque_cheio: true,
    })
    const segundo = registro({
      data: '2026-06-20',
      criado_em: '2026-06-20T18:00:00.000Z',
      odometro: 84600,
      litros: 10000,
      tanque_cheio: true,
    })

    expect(consumoMedio([segundo, primeiro])).toEqual({
      valor: 12000,
      aproximado: false,
    })
  })
})

describe('intervalosDeConsumo', () => {
  it('expõe distância e litros de cada intervalo, em ordem cronológica', () => {
    const intervalos = intervalosDeConsumo([
      cheio('2026-06-05', 84120, 41732),
      cheio('2026-06-20', 84480, 30500),
      parcial('2026-07-04', 84690, 20000),
      cheio('2026-07-18', 84980, 22100),
    ])

    expect(intervalos).toEqual([
      {
        odometro_inicial: 84120,
        odometro_final: 84480,
        distancia: 360,
        litros: 30500,
        aproximado: false,
      },
      {
        odometro_inicial: 84480,
        odometro_final: 84980,
        distancia: 500,
        litros: 42100,
        aproximado: true,
      },
    ])
  })

  it('não devolve intervalo nenhum antes do primeiro cheio com odômetro', () => {
    expect(
      intervalosDeConsumo([
        parcial('2026-06-01', 1000, 20000),
        parcial('2026-06-10', 1400, 20000),
        cheio('2026-06-20', 1800, 20000),
      ]),
    ).toEqual([])
  })
})
