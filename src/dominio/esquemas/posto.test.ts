import { describe, expect, it } from 'vitest'

import {
  esquemaPosto,
  normalizarApelidoDePosto,
  postoSemelhante,
} from '@/dominio/esquemas/posto'

const POSTO_VALIDO = {
  id: '30000000-0000-4000-8000-000000000001',
  casa_id: '00000000-0000-4000-8000-000000000001',
  apelido: 'Shell da Av. Brasil',
  bandeira: 'shell',
  favorito: true,
  arquivado_em: null,
  criado_em: '2026-05-30T13:00:00.000Z',
  atualizado_em: '2026-05-30T13:00:00.000Z',
}

describe('esquemaPosto', () => {
  it('aceita bandeira nula, que é opcional na 4.4', () => {
    expect(esquemaPosto.safeParse({ ...POSTO_VALIDO, bandeira: null }).success).toBe(
      true,
    )
  })

  it('recusa bandeira fora do enum e apelido acima de 50', () => {
    expect(
      esquemaPosto.safeParse({ ...POSTO_VALIDO, bandeira: 'texaco' }).success,
    ).toBe(false)
    expect(
      esquemaPosto.safeParse({ ...POSTO_VALIDO, apelido: 'x'.repeat(51) }).success,
    ).toBe(false)
  })
})

/**
 * O aviso de nome parecido da 4.4, que existe só no cliente porque garantir
 * isso no Postgres exigiria extensão `unaccent`, função wrapper e coluna
 * gerada.
 */
describe('normalizarApelidoDePosto', () => {
  it('tira acento, caixa e espaço repetido', () => {
    expect(normalizarApelidoDePosto('Posto do Zé')).toBe('posto do ze')
    expect(normalizarApelidoDePosto('  SHELL   Av   Brasil ')).toBe(
      'shell av brasil',
    )
    expect(normalizarApelidoDePosto('Ipiranga São João')).toBe('ipiranga sao joao')
  })
})

describe('postoSemelhante', () => {
  const postos = [
    esquemaPosto.parse(POSTO_VALIDO),
    esquemaPosto.parse({
      ...POSTO_VALIDO,
      id: '30000000-0000-4000-8000-000000000003',
      apelido: 'Posto do Zé',
      bandeira: 'branca',
      favorito: false,
    }),
  ]

  it('encontra o parecido e devolve o posto, para a tela poder citar o nome', () => {
    expect(postoSemelhante('posto do ze', postos)?.apelido).toBe('Posto do Zé')
    expect(postoSemelhante('  SHELL DA AV. BRASIL  ', postos)?.apelido).toBe(
      'Shell da Av. Brasil',
    )
  })

  it('devolve null para nome novo e para nome vazio', () => {
    expect(postoSemelhante('Ipiranga do Centro', postos)).toBeNull()
    expect(postoSemelhante('   ', postos)).toBeNull()
  })
})
