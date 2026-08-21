import { describe, expect, it } from 'vitest'

import { aplicarMascara, escreverMascara, lerDigitos } from '@/ui/mascara'

describe('lerDigitos', () => {
  it('lê só os dígitos, e o resultado é a menor unidade', () => {
    expect(lerDigitos('5000')).toBe(5000)
    expect(lerDigitos('50,00')).toBe(5000)
    expect(lerDigitos('R$ 1.234,56')).toBe(123456)
    expect(lerDigitos('41,732')).toBe(41732)
  })

  it('campo vazio é null, não zero', () => {
    expect(lerDigitos('')).toBeNull()
    expect(lerDigitos('R$ ,')).toBeNull()
  })

  it('aceita o zero digitado', () => {
    expect(lerDigitos('0')).toBe(0)
    expect(lerDigitos('000')).toBe(0)
  })

  it('não estoura o inteiro seguro', () => {
    expect(lerDigitos('9'.repeat(16))).toBeNull()
    expect(lerDigitos(`${'0'.repeat(20)}5`)).toBe(5)
  })
})

describe('escreverMascara', () => {
  it('põe a vírgula no lugar das casas da unidade', () => {
    expect(escreverMascara(5000, 2)).toBe('50,00')
    expect(escreverMascara(7, 2)).toBe('0,07')
    expect(escreverMascara(41732, 3)).toBe('41,732')
    expect(escreverMascara(85600, 0)).toBe('85.600')
  })

  it('null é campo vazio, não zero', () => {
    expect(escreverMascara(null, 2)).toBe('')
  })
})

describe('aplicarMascara', () => {
  it('acumula dígito pela direita', () => {
    let valor: number | null = null
    for (const tecla of ['5', '50', '500', '5000']) {
      valor = aplicarMascara(tecla, valor, 9_999_999)
    }
    expect(valor).toBe(5000)
    expect(escreverMascara(valor, 2)).toBe('50,00')
  })

  it('ignora a tecla que passaria do teto, em vez de cortar o número', () => {
    // Cortar transformaria mil reais em cem reais, erro de dez vezes que a
    // pessoa só descobre depois.
    expect(aplicarMascara('12345678', 1_234_567, 9_999_999)).toBe(1_234_567)
    expect(aplicarMascara('9999999', 999_999, 9_999_999)).toBe(9_999_999)
  })

  it('apagar tudo volta para null', () => {
    expect(aplicarMascara('', 5000, 9_999_999)).toBeNull()
  })
})
