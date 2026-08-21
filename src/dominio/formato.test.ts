import { describe, expect, it } from 'vitest'

import {
  formatarConsumo,
  formatarCustoPorKm,
  formatarDataCurta,
  formatarDataLonga,
  formatarLitros,
  formatarMoeda,
  formatarMes,
  formatarMesCurto,
  formatarOdometro,
  formatarPrecoLitro,
  formatarProporcao,
  formatarVariacaoMensal,
} from '@/dominio/formato'

/**
 * Seção 8.5, conferida com igualdade exata. Aqui não cabe `toMatch` nem
 * comparação frouxa: a especificação escreve a saída caractere por caractere,
 * e o alinhamento em coluna do histórico (critério de aceite 14) depende de o
 * formato não variar.
 */
describe('formatarMoeda', () => {
  it('sempre com separador de milhar e duas casas', () => {
    expect(formatarMoeda(123456)).toBe('R$ 1.234,56')
    expect(formatarMoeda(24618)).toBe('R$ 246,18')
    expect(formatarMoeda(100)).toBe('R$ 1,00')
    expect(formatarMoeda(7)).toBe('R$ 0,07')
    expect(formatarMoeda(0)).toBe('R$ 0,00')
    expect(formatarMoeda(100_000_000)).toBe('R$ 1.000.000,00')
    expect(formatarMoeda(999_999_999)).toBe('R$ 9.999.999,99')
  })

  it('põe o sinal antes do símbolo', () => {
    expect(formatarMoeda(-123456)).toBe('-R$ 1.234,56')
  })

  it('separa o símbolo com espaço comum, não com espaço não separável', () => {
    // É o motivo de a formatação não usar Intl.NumberFormat, que em pt-BR
    // insere U+00A0 aqui e faria a saída divergir da 8.5.
    expect(formatarMoeda(123456)).not.toContain('\u00a0')
    expect(formatarMoeda(123456).charCodeAt(2)).toBe(32)
  })
})

describe('formatarLitros', () => {
  it('duas casas, com sufixo', () => {
    expect(formatarLitros(41732)).toBe('41,73 L')
    expect(formatarLitros(1000)).toBe('1,00 L')
    expect(formatarLitros(500)).toBe('0,50 L')
    expect(formatarLitros(1_234_567)).toBe('1.234,57 L')
  })

  it('arredonda o mililitro pela regra do domínio', () => {
    // 41,735 L está exatamente na metade: sobe, por ser meio para longe do
    // zero.
    expect(formatarLitros(41735)).toBe('41,74 L')
    expect(formatarLitros(41734)).toBe('41,73 L')
  })
})

describe('formatarPrecoLitro', () => {
  it('três casas, no formato da 8.5', () => {
    expect(formatarPrecoLitro(5899)).toBe('R$ 5,899/L')
    expect(formatarPrecoLitro(4199)).toBe('R$ 4,199/L')
    expect(formatarPrecoLitro(899)).toBe('R$ 0,899/L')
    expect(formatarPrecoLitro(6000)).toBe('R$ 6,000/L')
  })
})

describe('formatarOdometro', () => {
  it('separador de milhar e nenhuma casa decimal', () => {
    expect(formatarOdometro(84120)).toBe('84.120 km')
    expect(formatarOdometro(999)).toBe('999 km')
    expect(formatarOdometro(1_234_567)).toBe('1.234.567 km')
    expect(formatarOdometro(0)).toBe('0 km')
  })
})

describe('formatarConsumo', () => {
  it('uma casa, com sufixo', () => {
    expect(formatarConsumo(11820)).toBe('11,8 km/L')
    expect(formatarConsumo(11876)).toBe('11,9 km/L')
    expect(formatarConsumo(9060)).toBe('9,1 km/L')
    expect(formatarConsumo(40000)).toBe('40,0 km/L')
    expect(formatarConsumo(950)).toBe('1,0 km/L')
  })
})

describe('formatarCustoPorKm', () => {
  it('duas casas, no formato da 8.5', () => {
    expect(formatarCustoPorKm(840)).toBe('R$ 0,84/km')
    expect(formatarCustoPorKm(661)).toBe('R$ 0,66/km')
    expect(formatarCustoPorKm(1184)).toBe('R$ 1,18/km')
    expect(formatarCustoPorKm(84)).toBe('R$ 0,08/km')
    expect(formatarCustoPorKm(4)).toBe('R$ 0,00/km')
  })

  it('arredonda o milirreal pela regra do domínio', () => {
    expect(formatarCustoPorKm(845)).toBe('R$ 0,85/km')
    expect(formatarCustoPorKm(844)).toBe('R$ 0,84/km')
  })
})

describe('formatarVariacaoMensal', () => {
  it('sinal sempre explícito e nenhuma casa decimal', () => {
    expect(formatarVariacaoMensal(112_000, 100_000)).toBe('+12%')
    expect(formatarVariacaoMensal(92_000, 100_000)).toBe('-8%')
    expect(formatarVariacaoMensal(200_000, 100_000)).toBe('+100%')
    expect(formatarVariacaoMensal(103_361, 97_250)).toBe('+6%')
  })

  it('arredonda para inteiro, sem casa decimal', () => {
    // 6,28% vira 6%, e 6,5% vira 7% pela regra meio para longe do zero.
    expect(formatarVariacaoMensal(106_280, 100_000)).toBe('+6%')
    expect(formatarVariacaoMensal(106_500, 100_000)).toBe('+7%')
    expect(formatarVariacaoMensal(93_500, 100_000)).toBe('-7%')
  })

  // 8.5: variação contra zero não é número, então não há o que exibir. Até a
  // 1.8 isto devolvia a palavra `novo`, e a 6.4 a colava num molde escrito para
  // percentual, produzindo "novo contra o mês anterior".
  it('não devolve variação quando o mês anterior não teve gasto', () => {
    expect(formatarVariacaoMensal(103_361, 0)).toBeNull()
    expect(formatarVariacaoMensal(1, 0)).toBeNull()
  })

  it('não usa sinal quando a variação arredonda para zero', () => {
    expect(formatarVariacaoMensal(100_000, 100_000)).toBe('0%')
    expect(formatarVariacaoMensal(99_800, 100_000)).toBe('0%')
    expect(formatarVariacaoMensal(100_200, 100_000)).toBe('0%')
  })

  // Os dois meses vazios não são ausência de variação, são variação nenhuma:
  // `0%`. É o caso que distingue "não houve gasto" de "não houve comparação".
  it('dá 0% quando os dois meses não tiveram gasto', () => {
    expect(formatarVariacaoMensal(0, 0)).toBe('0%')
  })
})

describe('formatação de data', () => {
  it('lista com dia e mês abreviado, sem ponto', () => {
    expect(formatarDataCurta('2026-08-12')).toBe('12 ago')
    expect(formatarDataCurta('2026-01-01')).toBe('1 jan')
    expect(formatarDataCurta('2026-12-31')).toBe('31 dez')
    expect(formatarDataCurta('2026-03-09')).toBe('9 mar')
  })

  it('detalhe com o mês inteiro', () => {
    expect(formatarDataLonga('2026-08-12')).toBe('12 de agosto de 2026')
    expect(formatarDataLonga('2026-03-05')).toBe('5 de março de 2026')
    expect(formatarDataLonga('2026-11-30')).toBe('30 de novembro de 2026')
  })

  it('não desloca o dia por causa de fuso', () => {
    // O bug clássico: passar por Date faria 2026-08-01 virar 31 de julho, por
    // ser meia-noite UTC.
    expect(formatarDataCurta('2026-08-01')).toBe('1 ago')
    expect(formatarDataLonga('2026-01-01')).toBe('1 de janeiro de 2026')
  })
})

describe('formatarMes', () => {
  it('segue a forma da data em detalhe, sem inventar um terceiro formato', () => {
    expect(formatarMes('2026-08')).toBe('agosto de 2026')
    expect(formatarMes('2026-01')).toBe('janeiro de 2026')
    expect(formatarMes('2026-12')).toBe('dezembro de 2026')
  })

  it('a forma curta é a da 9.1', () => {
    expect(formatarMesCurto('2026-08')).toBe('agosto/2026')
    expect(formatarMesCurto('2026-03')).toBe('março/2026')
  })
})

describe('formatarProporcao', () => {
  it('sem casa decimal e sem sinal, como no exemplo da 9.1', () => {
    expect(formatarProporcao(52_000, 124_050)).toBe('42%')
    expect(formatarProporcao(124_050, 124_050)).toBe('100%')
    expect(formatarProporcao(1, 124_050)).toBe('0%')
  })

  it('total zero é null, porque nada não é fração de nada', () => {
    expect(formatarProporcao(0, 0)).toBeNull()
  })
})
