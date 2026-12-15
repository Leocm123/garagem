import { describe, expect, it } from 'vitest'

import { erroDoRetornoDoLogin, textoDoErroDeLogin } from '@/dominio/login'

const APP = 'https://garagem.app/'

describe('erroDoRetornoDoLogin', () => {
  it('ignora a URL sem erro, inclusive a volta bem sucedida com ?code=', () => {
    expect(erroDoRetornoDoLogin(APP)).toBeNull()
    expect(erroDoRetornoDoLogin(`${APP}?code=abc`)).toBeNull()
    expect(erroDoRetornoDoLogin('não é url')).toBeNull()
  })

  /**
   * O formato do `loadFlowState` do Supabase Auth: só query, com o `sb`. É o
   * caminho do login expirado, o caso que motivou o módulo.
   */
  it('lê o erro da query e limpa a URL', () => {
    const resultado = erroDoRetornoDoLogin(
      `${APP}?error=invalid_request&error_code=bad_oauth_state&error_description=OAuth+callback+with+invalid+state&sb=`,
    )
    expect(resultado).toEqual({
      erro: { motivo: 'expirado', codigo: 'bad_oauth_state' },
      urlLimpa: APP,
    })
  })

  /** O formato do `redirectErrors`: os mesmos parâmetros na query e no fragmento. */
  it('limpa a query e o fragmento quando o erro vem nos dois', () => {
    const parametros =
      'error=server_error&error_code=unexpected_failure&error_description=Unable+to+exchange+external+code'
    const resultado = erroDoRetornoDoLogin(`${APP}?${parametros}&sb=#${parametros}&sb=`)
    expect(resultado).toEqual({
      erro: { motivo: 'desconhecido', codigo: 'unexpected_failure' },
      urlLimpa: APP,
    })
  })

  it('lê o erro só do fragmento', () => {
    const resultado = erroDoRetornoDoLogin(`${APP}#error=access_denied&error_description=x`)
    expect(resultado?.erro).toEqual({ motivo: 'cancelado', codigo: 'access_denied' })
    expect(resultado?.urlLimpa).toBe(APP)
  })

  it('preserva o que não é parâmetro de erro', () => {
    const resultado = erroDoRetornoDoLogin(`${APP}?outro=1&error=access_denied#ancora=2`)
    expect(resultado?.urlLimpa).toBe(`${APP}?outro=1#ancora=2`)
  })

  it('trata toda variação de state como login expirado', () => {
    for (const codigo of [
      'bad_oauth_state',
      'flow_state_expired',
      'flow_state_not_found',
      'oauth_client_state_expired',
      'oauth_client_state_not_found',
    ]) {
      expect(erroDoRetornoDoLogin(`${APP}?error_code=${codigo}`)?.erro.motivo).toBe(
        'expirado',
      )
    }
  })

  it('cai no desconhecido sem código reconhecível, e ainda informa o que veio', () => {
    expect(erroDoRetornoDoLogin(`${APP}?error=server_error`)?.erro).toEqual({
      motivo: 'desconhecido',
      codigo: 'server_error',
    })
    expect(erroDoRetornoDoLogin(`${APP}?error_description=algo`)?.erro).toEqual({
      motivo: 'desconhecido',
      codigo: 'sem_codigo',
    })
  })
})

describe('textoDoErroDeLogin', () => {
  it('tem frase para todo motivo', () => {
    for (const motivo of ['expirado', 'cancelado', 'desconhecido'] as const) {
      expect(textoDoErroDeLogin(motivo).length).toBeGreaterThan(0)
    }
  })
})
