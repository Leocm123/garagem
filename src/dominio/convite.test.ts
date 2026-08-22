import { describe, expect, it } from 'vitest'

import {
  motivoDaRecusa,
  textoDaRecusa,
  tokenDoTexto,
  type MotivoDaRecusa,
} from '@/dominio/convite'

/** 32 caracteres, que é o mínimo da restrição `convite_token_ck`. */
const TOKEN = 'a1b2c3d4e5f60718293a4b5c6d7e8f90'

describe('tokenDoTexto', () => {
  it('aceita o link inteiro, que é o que chega colado do WhatsApp', () => {
    expect(tokenDoTexto(`https://garagem.app/?convite=${TOKEN}`)).toBe(TOKEN)
    expect(tokenDoTexto(`https://garagem.app/?a=1&convite=${TOKEN}`)).toBe(TOKEN)
    expect(tokenDoTexto(`https://garagem.app/?convite=${TOKEN}&b=2`)).toBe(TOKEN)
    // O Supabase devolve o fragmento com o token de acesso na volta do OAuth.
    expect(tokenDoTexto(`https://garagem.app/?convite=${TOKEN}#access_token=x`)).toBe(
      TOKEN,
    )
  })

  it('aceita o token sozinho, que é o outro jeito de colar', () => {
    expect(tokenDoTexto(TOKEN)).toBe(TOKEN)
    expect(tokenDoTexto(`  ${TOKEN}  `)).toBe(TOKEN)
  })

  /**
   * Link errado é mais comum que token inválido, e os dois produzem telas
   * diferentes: aqui a pessoa precisa ouvir "confira o link", não esperar uma
   * ida ao servidor para ouvir o mesmo.
   */
  it('recusa o que não pode ser token, sem incomodar o servidor', () => {
    expect(tokenDoTexto('')).toBeNull()
    expect(tokenDoTexto('   ')).toBeNull()
    // Link sem o parâmetro: não há token nenhum ali.
    expect(tokenDoTexto('https://garagem.app/')).toBeNull()
    // Curto demais para a restrição do banco.
    expect(tokenDoTexto('abc123')).toBeNull()
    expect(tokenDoTexto(TOKEN.slice(0, 31))).toBeNull()
    // Duas palavras, que é uma frase e não um token.
    expect(tokenDoTexto(`o link é ${TOKEN}`)).toBeNull()
  })

  it('o limite de 32 é inclusivo, como o `char_length >= 32` do banco', () => {
    expect(tokenDoTexto(TOKEN)).toBe(TOKEN)
    expect(TOKEN).toHaveLength(32)
  })
})

/**
 * Os motivos vêm do texto dos `raise` da `aceitar_convite`, e as mensagens
 * abaixo são as literais da função. Se ela mudar um texto, é aqui que quebra.
 */
describe('motivoDaRecusa', () => {
  it('reconhece os três motivos que o convidado pode causar', () => {
    expect(motivoDaRecusa('Convite inválido')).toBe('invalido')
    expect(motivoDaRecusa('Convite expirado')).toBe('expirado')
    expect(motivoDaRecusa('Convite já utilizado')).toBe('usado')
  })

  it('reconhece quem já tem casa, que não é culpa do link', () => {
    expect(motivoDaRecusa('Usuário já pertence a uma casa')).toBe('ja-tem-casa')
  })

  /**
   * "Convite já utilizado" contém "convite", e "Convite inválido" também. Se a
   * ordem das comparações invertesse, o caso de já usado seria lido como
   * inválido e a pessoa ouviria para conferir um link que estava certo.
   */
  it('não confunde "já utilizado" com "inválido"', () => {
    expect(motivoDaRecusa('Convite já utilizado')).not.toBe('invalido')
  })

  it('o que não reconhece cai no desconhecido, não lança', () => {
    expect(motivoDaRecusa('')).toBe('desconhecido')
    expect(motivoDaRecusa('Failed to fetch')).toBe('desconhecido')
    expect(motivoDaRecusa('Não autenticado')).toBe('desconhecido')
  })

  it('não depende de caixa, porque a mensagem passa por camadas', () => {
    expect(motivoDaRecusa('CONVITE EXPIRADO')).toBe('expirado')
    expect(motivoDaRecusa('convite já utilizado')).toBe('usado')
  })
})

describe('textoDaRecusa', () => {
  const motivos: MotivoDaRecusa[] = [
    'invalido',
    'expirado',
    'usado',
    'ja-tem-casa',
    'desconhecido',
  ]

  it('todo motivo tem frase própria, e nenhuma se repete', () => {
    const frases = motivos.map(textoDaRecusa)
    expect(new Set(frases).size).toBe(motivos.length)
  })

  /**
   * A frase existe para quem não sabe o que é token. Em três dos quatro casos a
   * única ação possível é pedir outro link, e isso precisa estar escrito — não
   * deduzido.
   */
  it('os três casos de link morto dizem para pedir outro', () => {
    expect(textoDaRecusa('invalido')).toContain('peça outro')
    expect(textoDaRecusa('expirado')).toContain('Peça um novo')
    expect(textoDaRecusa('usado')).toContain('peça outro')
  })

  it('nenhuma frase usa a palavra token', () => {
    for (const frase of motivos.map(textoDaRecusa)) {
      expect(frase.toLowerCase()).not.toContain('token')
    }
  })

  it('a de expirado diz o prazo, que é a informação que falta', () => {
    expect(textoDaRecusa('expirado')).toContain('7 dias')
  })
})
