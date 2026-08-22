import { describe, expect, it } from 'vitest'

import { comoErro, mensagemDoErro } from '@/dados/erro'

const ALTERNATIVA = 'Não foi possível. Precisa de conexão (7.4).'

/**
 * A forma **de verdade** do erro que `.from()` e `.rpc()` devolvem, medida
 * contra um servidor local que responde 400 com o corpo do PostgREST.
 *
 * É objeto literal, e é isso que o teste precisa usar. Construir aqui um
 * `new PostgrestError(...)` daria um `Error` de verdade e o teste passaria sem
 * cobrir nada — foi exatamente esse o defeito original: a tipagem promete uma
 * coisa e o runtime entrega outra.
 */
const DO_POSTGREST = {
  message: 'Convite expirado',
  code: 'P0001',
  details: null,
  hint: null,
}

describe('mensagemDoErro', () => {
  /** O caso que motivou a função existir. */
  it('lê a mensagem do objeto do PostgREST, que não é Error', () => {
    expect(DO_POSTGREST instanceof Error).toBe(false)
    expect(mensagemDoErro(DO_POSTGREST, ALTERNATIVA)).toBe('Convite expirado')
  })

  it('lê a mensagem de Error de verdade, que é o caminho de auth e do Zod', () => {
    expect(mensagemDoErro(new Error('Credenciais inválidas'), ALTERNATIVA)).toBe(
      'Credenciais inválidas',
    )
    expect(mensagemDoErro(new TypeError('tipo errado'), ALTERNATIVA)).toBe('tipo errado')
  })

  /**
   * `DOMException` é o que `navigator.share` rejeita ao cancelar, e medi que ela
   * **é** instância de `Error`. O caso está aqui para que essa medição fique
   * registrada em teste, e não só numa sondagem que ninguém repete.
   */
  it('DOMException é Error, e a mensagem sai dela', () => {
    const cancelado = new DOMException('compartilhamento cancelado', 'AbortError')
    expect(cancelado instanceof Error).toBe(true)
    expect(mensagemDoErro(cancelado, ALTERNATIVA)).toBe('compartilhamento cancelado')
  })

  it('aceita string solta, que é o que `throw "texto"` produz', () => {
    expect(mensagemDoErro('quebrou', ALTERNATIVA)).toBe('quebrou')
  })

  /**
   * Falha de rede rejeita sem mensagem que sirva para alguém ler, e é aí que a
   * alternativa da tela — em geral a explicação da 7.4 — é a resposta certa.
   */
  it('cai na alternativa quando não há mensagem utilizável', () => {
    expect(mensagemDoErro(null, ALTERNATIVA)).toBe(ALTERNATIVA)
    expect(mensagemDoErro(undefined, ALTERNATIVA)).toBe(ALTERNATIVA)
    expect(mensagemDoErro({}, ALTERNATIVA)).toBe(ALTERNATIVA)
    expect(mensagemDoErro(42, ALTERNATIVA)).toBe(ALTERNATIVA)
    expect(mensagemDoErro([], ALTERNATIVA)).toBe(ALTERNATIVA)
  })

  /**
   * Mensagem vazia é ausência de mensagem, não mensagem. Sem isto, a tela
   * mostraria um espaço em branco onde deveria estar a explicação — pior que a
   * alternativa genérica, porque não diz nada e parece defeito.
   */
  it('trata mensagem vazia ou só espaço como ausência', () => {
    expect(mensagemDoErro(new Error(''), ALTERNATIVA)).toBe(ALTERNATIVA)
    expect(mensagemDoErro(new Error('   '), ALTERNATIVA)).toBe(ALTERNATIVA)
    expect(mensagemDoErro({ message: '' }, ALTERNATIVA)).toBe(ALTERNATIVA)
    expect(mensagemDoErro({ message: '  ' }, ALTERNATIVA)).toBe(ALTERNATIVA)
    expect(mensagemDoErro('', ALTERNATIVA)).toBe(ALTERNATIVA)
  })

  it('ignora `message` que não é string', () => {
    expect(mensagemDoErro({ message: 42 }, ALTERNATIVA)).toBe(ALTERNATIVA)
    expect(mensagemDoErro({ message: null }, ALTERNATIVA)).toBe(ALTERNATIVA)
    expect(mensagemDoErro({ message: { a: 1 } }, ALTERNATIVA)).toBe(ALTERNATIVA)
  })
})

describe('comoErro', () => {
  it('transforma o objeto do PostgREST em Error que carrega a mensagem', () => {
    const erro = comoErro(DO_POSTGREST)
    expect(erro).toBeInstanceOf(Error)
    expect(erro.message).toBe('Convite expirado')
  })

  /**
   * Preserva a identidade do que já era `Error`, e não só a mensagem: o
   * `AbortError` do `navigator.share` é distinguido por `name`, e embrulhar
   * apagaria essa informação.
   */
  it('devolve o mesmo objeto quando já é Error', () => {
    const original = new DOMException('cancelado', 'AbortError')
    expect(comoErro(original)).toBe(original)
    expect(comoErro(original).name).toBe('AbortError')

    const outro = new Error('já era Error')
    expect(comoErro(outro)).toBe(outro)
  })

  it('sempre devolve Error, mesmo sem nada aproveitável', () => {
    for (const entrada of [null, undefined, {}, 42, [], '']) {
      expect(comoErro(entrada)).toBeInstanceOf(Error)
      expect(comoErro(entrada).message).not.toBe('')
    }
  })
})
