/**
 * TEMPORÁRIO. Existe só para provar que a ligação Vitest + alias `@` +
 * domínio funciona, e que os números do consumo e da derivação batem com a
 * conta feita à mão. **Apagar** quando a suíte real da 13.10 entrar, com um
 * arquivo de teste por módulo do domínio.
 */
import { describe, expect, it } from 'vitest'

import { consumoMedio } from '@/dominio/consumo'
import { derivar } from '@/dominio/derivacao'
import { esquemaEntradaDeVeiculo } from '@/dominio/esquemas/veiculo'
import { formatarMoeda, formatarConsumo, formatarDataCurta } from '@/dominio/formato'
import { dividirArredondando } from '@/dominio/unidades'
import type { RegistroDeCalculo } from '@/dominio/registros'

const base = { criado_em: '2026-06-05T21:40:00.000Z', valor_total: 10000 }
const registros: RegistroDeCalculo[] = [
  { ...base, id: 'a', data: '2026-06-05', litros: 41732, odometro: 84120, tanque_cheio: true },
  { ...base, id: 'b', data: '2026-06-20', litros: 30500, odometro: 84480, tanque_cheio: true },
]

describe('fumaça', () => {
  it('roda', () => {
    expect(dividirArredondando(5, 2)).toBe(3)
    expect(formatarMoeda(123456)).toBe('R$ 1.234,56')
    expect(formatarDataCurta('2026-08-12')).toBe('12 ago')
    expect(consumoMedio(registros)).toEqual({ valor: 11803, aproximado: false })
    expect(formatarConsumo(11803)).toBe('11,8 km/L')
    expect(derivar({ valor_total: 24618, litros: 41732, preco_litro: null }).preco_litro).toBe(5899)
    expect(
      esquemaEntradaDeVeiculo.safeParse({
        apelido: 'Civic do pai',
        tipo: 'carro',
        cor: 'azul',
        combustiveis_aceitos: ['gasolina', 'etanol'],
        combustivel_padrao: 'diesel',
        marca: null,
        modelo: null,
        ano: 2019,
        placa: null,
      }).success,
    ).toBe(false)
  })
})
