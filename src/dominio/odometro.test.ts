import { describe, expect, it } from 'vitest'

import {
  avisoDeOdometro,
  LIMITE_DE_SALTO_KM,
  odometroAnterior,
} from '@/dominio/odometro'
import { registro } from '@/dominio/registros-de-teste'

/**
 * Regra 5.5. As duas verificações são avisos, nunca bloqueios: nada aqui
 * impede salvar, e é isso que a 5.5 item 3 exige.
 */
describe('avisoDeOdometro', () => {
  it('avisa quando o valor é menor que o último registrado', () => {
    expect(avisoDeOdometro(84000, 84480)).toEqual({
      tipo: 'regressivo',
      informado: 84000,
      anterior: 84480,
    })
  })

  it('avisa quando o salto passa de 2000 km', () => {
    expect(avisoDeOdometro(86481, 84480)).toEqual({
      tipo: 'salto',
      informado: 86481,
      anterior: 84480,
      diferenca: 2001,
    })
  })

  it('não avisa em salto de exatamente 2000 km, que não é "maior que 2000"', () => {
    expect(avisoDeOdometro(84480 + LIMITE_DE_SALTO_KM, 84480)).toBeNull()
  })

  it('não avisa no caso comum', () => {
    expect(avisoDeOdometro(84980, 84480)).toBeNull()
    expect(avisoDeOdometro(84480, 84480)).toBeNull()
  })

  it('prefere o aviso de regressivo quando os dois casos se sobrepõem', () => {
    const aviso = avisoDeOdometro(80000, 84480)
    expect(aviso?.tipo).toBe('regressivo')
  })

  it('não avisa sem odômetro informado nem sem registro anterior', () => {
    expect(avisoDeOdometro(null, 84480)).toBeNull()
    expect(avisoDeOdometro(84980, null)).toBeNull()
    expect(avisoDeOdometro(null, null)).toBeNull()
  })

  it('não avisa no primeiro odômetro da vida do veículo', () => {
    expect(avisoDeOdometro(300_000, null)).toBeNull()
  })
})

describe('odometroAnterior', () => {
  const historico = [
    registro({ data: '2026-06-05', odometro: 84120 }),
    registro({ data: '2026-06-20', odometro: 84480 }),
    registro({ data: '2026-07-04', odometro: null }),
    registro({ data: '2026-07-18', odometro: 84980 }),
  ]

  it('pega o último anterior à data, ignorando quem não tem odômetro', () => {
    expect(odometroAnterior(historico, '2026-07-10')).toBe(84480)
    expect(odometroAnterior(historico, '2026-08-01')).toBe(84980)
  })

  it('conta o registro do mesmo dia como anterior', () => {
    expect(odometroAnterior(historico, '2026-06-20')).toBe(84480)
  })

  it('devolve null quando não existe nenhum anterior', () => {
    expect(odometroAnterior(historico, '2026-06-01')).toBeNull()
    expect(odometroAnterior([], '2026-06-01')).toBeNull()
  })

  it('não deixa o registro em edição ser o anterior de si mesmo', () => {
    const emEdicao = historico[1]

    expect(odometroAnterior(historico, emEdicao.data, emEdicao.id)).toBe(84120)
  })

  it('serve de entrada direta para o aviso', () => {
    const anterior = odometroAnterior(historico, '2026-08-01')

    expect(avisoDeOdometro(84900, anterior)).toEqual({
      tipo: 'regressivo',
      informado: 84900,
      anterior: 84980,
    })
  })
})
