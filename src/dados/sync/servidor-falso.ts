import type { SupabaseClient } from '@supabase/supabase-js'

/**
 * Servidor em memória com o pedaço do PostgREST que o sync usa. **Só de
 * teste**: nenhum módulo de produção importa este arquivo.
 *
 * Existe porque o critério de aceite 4 — registrar em modo avião, voltar a
 * conexão, sincronizar sem duplicar — não tem como ser verificado contra o
 * Supabase de verdade num teste de unidade, e é justamente o comportamento mais
 * delicado do projeto.
 *
 * Imita quatro coisas que o servidor de verdade faz e que o sync depende de que
 * sejam verdade:
 *
 * 1. **`atualizado_em` é sempre do servidor** (13.5). O relógio aqui é um
 *    contador monotônico, então o pull incremental tem ordem estável e o teste
 *    não depende do relógio da máquina
 * 2. **`criado_em` é imutável** no update, como o trigger da 13.5
 * 3. **Upsert por `id` é idempotente**, que é o que sustenta o reenvio (13.6)
 * 4. **A escrita devolve a linha gravada**, como o `.select()` do PostgREST
 *
 * O que ele **não** imita: RLS, os triggers de coerência e a validação de data
 * futura. Essas regras têm a camada de teste própria delas, o harness SQL sobre
 * PGlite (13.10), e duplicá-las aqui daria a falsa impressão de que este teste
 * cobre segurança.
 */

type Linha = Record<string, unknown>

type Falha = { message: string; code: string }

export type ServidorFalso = {
  /** O que o push e o pull recebem no lugar do client do Supabase. */
  cliente: SupabaseClient
  /** Estado do servidor, para o teste conferir o que chegou. */
  linhas: (tabela: string) => Linha[]
  semear: (tabela: string, linhas: readonly Linha[]) => void
  /** Simula falta de conexão: `fetch` que não responde. */
  ficarOffline: () => void
  voltarOnline: () => void
  /** Faz a próxima escrita ser recusada por regra, como um trigger faria. */
  recusarProximaEscrita: (mensagem: string, codigo?: string) => void
  /** Quantas requisições de cada tipo chegaram. */
  contagem: () => { upserts: number; selects: number }
}

export function criarServidorFalso(
  primeiroInstante = '2026-08-20T12:00:00.000Z',
): ServidorFalso {
  const tabelas = new Map<string, Map<string, Linha>>()
  let relogio = Date.parse(primeiroInstante)
  let offline = false
  let recusa: Falha | null = null
  let upserts = 0
  let selects = 0

  const proximoInstante = () => {
    relogio += 1000
    return new Date(relogio).toISOString()
  }

  const tabelaDe = (nome: string) => {
    const existente = tabelas.get(nome)
    if (existente !== undefined) return existente
    const nova = new Map<string, Linha>()
    tabelas.set(nome, nova)
    return nova
  }

  const semConexao = () => {
    // O client do Supabase propaga a falha do `fetch` como exceção, e é assim
    // que o push e o pull descobrem que não há conexão.
    throw new TypeError('fetch failed')
  }

  const cliente = {
    from(nome: string) {
      const armazenada = tabelaDe(nome)

      return {
        select(_colunas: string) {
          return {
            gt(coluna: string, valor: string) {
              return {
                order(ordenarPor: string, opcoes: { ascending: boolean }) {
                  selects += 1
                  if (offline) semConexao()

                  const encontradas = [...armazenada.values()]
                    .filter((linha) => String(linha[coluna]) > valor)
                    .sort((a, b) => {
                      const esquerda = String(a[ordenarPor])
                      const direita = String(b[ordenarPor])
                      if (esquerda === direita) return 0
                      const menor = esquerda < direita ? -1 : 1
                      return opcoes.ascending ? menor : -menor
                    })

                  return Promise.resolve({ data: encontradas, error: null })
                },
              }
            },
          }
        },

        upsert(linha: Linha, _opcoes: { onConflict: string }) {
          return {
            select() {
              upserts += 1
              if (offline) semConexao()

              if (recusa !== null) {
                const falha = recusa
                recusa = null
                return Promise.resolve({ data: null, error: falha })
              }

              const id = String(linha.id)
              const anterior = armazenada.get(id)
              const gravada: Linha = {
                ...linha,
                // Imutável no update (13.5): o valor que já está gravado vence.
                criado_em: anterior?.criado_em ?? linha.criado_em ?? proximoInstante(),
                atualizado_em: proximoInstante(),
              }

              armazenada.set(id, gravada)
              return Promise.resolve({ data: [gravada], error: null })
            },
          }
        },
      }
    },
  }

  return {
    cliente: cliente as unknown as SupabaseClient,
    linhas: (nome) => [...tabelaDe(nome).values()],
    semear: (nome, linhas) => {
      const armazenada = tabelaDe(nome)
      for (const linha of linhas) armazenada.set(String(linha.id), linha)
    },
    ficarOffline: () => {
      offline = true
    },
    voltarOnline: () => {
      offline = false
    },
    recusarProximaEscrita: (mensagem, codigo = 'P0001') => {
      recusa = { message: mensagem, code: codigo }
    },
    contagem: () => ({ upserts, selects }),
  }
}
