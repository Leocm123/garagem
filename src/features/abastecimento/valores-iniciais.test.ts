import { describe, expect, it } from 'vitest'

import { valoresIniciais } from '@/features/abastecimento/valores-iniciais'
import { hojeEmSaoPaulo } from '@/dominio'
import {
  ID_CIVIC,
  ID_LEONARDO,
  ID_MOTO,
  ID_ONIX,
  VEICULOS,
} from '@/dominio/fixtures/frota'

/**
 * O pré-preenchimento da 6.5. Testado sem DOM porque é ele que decide se o caso
 * comum tem três toques ou cinco: veículo errado na abertura significa dois
 * toques a mais em todo registro.
 */
describe('valoresIniciais', () => {
  const contexto = {
    usuarioId: ID_LEONARDO,
    ultimoVeiculoId: ID_ONIX,
    veiculosAtivos: VEICULOS,
  }

  it('abre com o último veículo abastecido por este usuário', () => {
    expect(valoresIniciais(contexto)?.veiculo_id).toBe(ID_ONIX)
  })

  it('abre com hoje no fuso da casa, nunca com data futura', () => {
    const iniciais = valoresIniciais(contexto)
    expect(iniciais?.data).toBe(hojeEmSaoPaulo())
  })

  it('abre com o próprio usuário como pagante e tanque cheio desligado', () => {
    const iniciais = valoresIniciais(contexto)
    expect(iniciais?.pagante_id).toBe(ID_LEONARDO)
    expect(iniciais?.tanque_cheio).toBe(false)
  })

  it('abre com o combustível padrão do veículo já escolhido (5.2)', () => {
    const flex = valoresIniciais({ ...contexto, ultimoVeiculoId: ID_CIVIC })
    const moto = valoresIniciais({ ...contexto, ultimoVeiculoId: ID_MOTO })

    expect(flex?.combustivel).toBe('gasolina')
    expect(moto?.combustivel).toBe('gasolina')
  })

  it('cai no primeiro veículo quando o usuário nunca registrou nada', () => {
    const iniciais = valoresIniciais({ ...contexto, ultimoVeiculoId: null })
    expect(iniciais?.veiculo_id).toBe(VEICULOS[0].id)
  })

  it('não abre com veículo arquivado, que nem aparece no seletor', () => {
    const ativos = VEICULOS.filter((veiculo) => veiculo.id !== ID_ONIX)
    const iniciais = valoresIniciais({ ...contexto, veiculosAtivos: ativos })

    // O Onix foi arquivado depois do último abastecimento dele. Abrir com uma
    // escolha invisível deixaria o botão recusando sem explicação.
    expect(iniciais?.veiculo_id).toBe(ativos[0].id)
  })

  it('devolve null quando não há veículo ativo nenhum', () => {
    expect(valoresIniciais({ ...contexto, veiculosAtivos: [] })).toBeNull()
  })

  it('abre sem litros, sem odômetro, sem posto e sem observação', () => {
    const iniciais = valoresIniciais(contexto)

    // A 6.5 manda deixar tudo isso atrás de "Mais detalhes", e nada preenchido
    // por engano: campo opcional em branco é coluna nula (4.5).
    expect(iniciais?.litros).toBeNull()
    expect(iniciais?.preco_litro).toBeNull()
    expect(iniciais?.odometro).toBeNull()
    expect(iniciais?.posto_id).toBeNull()
    expect(iniciais?.observacao).toBeNull()
  })
})
