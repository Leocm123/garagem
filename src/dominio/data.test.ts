import { describe, expect, it } from 'vitest'

import {
  anoEmSaoPaulo,
  dataEhFutura,
  esquemaDataNaoFutura,
  hojeEmSaoPaulo,
} from '@/dominio/data'

/** Regra 5.6 e o fuso fixo da casa. */
describe('hojeEmSaoPaulo', () => {
  it('usa o fuso da casa, não o UTC', () => {
    // 02:30 UTC do dia 20 ainda é 23:30 do dia 19 em São Paulo. Se o app
    // usasse UTC, quem abastece de madrugada teria o registro datado no dia
    // seguinte.
    expect(hojeEmSaoPaulo(new Date('2026-08-20T02:30:00.000Z'))).toBe('2026-08-19')
    expect(hojeEmSaoPaulo(new Date('2026-08-20T03:30:00.000Z'))).toBe('2026-08-20')
  })

  it('devolve sempre AAAA-MM-DD com dois dígitos', () => {
    expect(hojeEmSaoPaulo(new Date('2026-01-05T15:00:00.000Z'))).toBe('2026-01-05')
  })

  it('sem argumento, responde pelo relógio de agora', () => {
    expect(hojeEmSaoPaulo()).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })
})

describe('anoEmSaoPaulo', () => {
  it('vira o ano no fuso da casa, não à meia-noite UTC', () => {
    // 01:00 UTC de 1º de janeiro ainda é 31 de dezembro em São Paulo.
    expect(anoEmSaoPaulo(new Date('2027-01-01T01:00:00.000Z'))).toBe(2026)
    expect(anoEmSaoPaulo(new Date('2027-01-01T03:00:00.000Z'))).toBe(2027)
  })
})

describe('dataEhFutura', () => {
  it('compara dia de calendário', () => {
    expect(dataEhFutura('2026-08-21', '2026-08-20')).toBe(true)
    expect(dataEhFutura('2026-08-20', '2026-08-20')).toBe(false)
    expect(dataEhFutura('2026-08-19', '2026-08-20')).toBe(false)
    expect(dataEhFutura('2025-01-01', '2026-08-20')).toBe(false)
  })
})

describe('esquemaDataNaoFutura', () => {
  const umDia = 24 * 60 * 60 * 1000

  it('aceita hoje e recusa amanhã', () => {
    const hoje = hojeEmSaoPaulo()
    const amanha = hojeEmSaoPaulo(new Date(Date.now() + umDia))

    expect(esquemaDataNaoFutura.safeParse(hoje).success).toBe(true)
    expect(esquemaDataNaoFutura.safeParse(amanha).success).toBe(false)
  })

  it('aceita data retroativa sem limite (5.6)', () => {
    expect(esquemaDataNaoFutura.safeParse('1998-03-21').success).toBe(true)
  })

  it('recusa data inexistente e formato errado', () => {
    expect(esquemaDataNaoFutura.safeParse('2026-02-30').success).toBe(false)
    expect(esquemaDataNaoFutura.safeParse('2026-8-2').success).toBe(false)
    expect(esquemaDataNaoFutura.safeParse('02/08/2026').success).toBe(false)
  })
})
