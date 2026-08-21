import { base } from '@/dados/dexie'
import { abastecimentoParaServidor } from '@/dados/sync/mapa'
import { operacaoDeUpsert } from '@/dados/sync/outbox'
import {
  derivar,
  esquemaAbastecimento,
  type Abastecimento,
  type EntradaDeAbastecimento,
} from '@/dominio'

/**
 * Escrita local da 13.6: grava no Dexie e enfileira no outbox, na mesma
 * transação.
 *
 * A ordem da 13.6 é: gerar uuid no cliente, gravar no Dexie (a interface já
 * reflete), enfileirar a operação, disparar o push de forma otimista. As três
 * primeiras acontecem aqui; a quarta é de quem compõe (`sync/index.ts`), para
 * que este módulo não precise conhecer a rede.
 *
 * **Por que uma transação.** Se a linha entrasse no Dexie sem a operação
 * correspondente, ela existiria na tela e nunca chegaria ao servidor, e
 * ninguém perceberia até alguém comparar dois aparelhos. O contrário é igual de
 * ruim. Ou os dois acontecem, ou nenhum.
 *
 * **O que este módulo não faz.** Não verifica se a pessoa pode editar. A regra
 * 5.7 é da policy `alterar` (13.5), que é a fronteira de verdade, e da tela,
 * que usa `podeAlterarAbastecimento` para não oferecer um botão que o banco vai
 * recusar. Repetir a verificação aqui seria a mesma regra em três lugares.
 */

export type ContextoDeEscrita = {
  casa_id: string
  /** O usuário logado. Vira `registrado_por_id` na criação (4.5). */
  usuario_id: string
  /** Injetáveis para teste, e só para isso. */
  agora?: () => Date
  novoId?: () => string
}

function instante(contexto: ContextoDeEscrita): string {
  return (contexto.agora?.() ?? new Date()).toISOString()
}

function gerarId(contexto: ContextoDeEscrita): string {
  return contexto.novoId?.() ?? crypto.randomUUID()
}

/**
 * Grava a linha e a operação atomicamente.
 *
 * Operação pendente do mesmo registro é **substituída**, não acumulada. O
 * upsert manda a linha inteira, então duas operações do mesmo id seriam a
 * versão velha seguida da nova: trabalho dobrado, e uma janela em que a tela
 * mostra o estado antigo depois de a primeira subir. A posição na fila é a da
 * primeira alteração pendente, que é a ordem em que as coisas de fato
 * aconteceram.
 */
async function gravar(
  linha: Abastecimento,
  contexto: ContextoDeEscrita,
): Promise<Abastecimento> {
  const agora = instante(contexto)
  const payload = abastecimentoParaServidor(linha)

  await base.transaction('rw', [base.abastecimento, base.outbox], async () => {
    await base.abastecimento.put(linha)

    const pendente = await base.outbox
      .filter((operacao) => operacao.payload.id === linha.id)
      .first()

    if (pendente === undefined) {
      await base.outbox.add(operacaoDeUpsert(gerarId(contexto), payload, agora))
      return
    }

    await base.outbox.put({
      ...pendente,
      payload,
      // O erro anterior era de um payload que não existe mais.
      erro: null,
    })
  })

  return linha
}

/** Novo abastecimento (6.5). O uuid é do cliente, nunca do servidor (7.1). */
export async function criarAbastecimento(
  entrada: EntradaDeAbastecimento,
  contexto: ContextoDeEscrita,
): Promise<Abastecimento> {
  const agora = instante(contexto)
  const derivada = derivar(entrada)

  // O parse não é cerimônia: é o que garante que nenhuma linha inválida entre
  // na base local, onde ela viraria erro de tela em vez de erro de formulário.
  // A inconsistência da 5.1 já foi decidida e avisada pelo formulário; aqui só
  // o resultado dela é gravado.
  const linha = esquemaAbastecimento.parse({
    ...entrada,
    id: gerarId(contexto),
    casa_id: contexto.casa_id,
    litros: derivada.litros,
    preco_litro: derivada.preco_litro,
    registrado_por_id: contexto.usuario_id,
    criado_em: agora,
    // Provisório: o servidor tem a palavra final (13.5), e o push escreve a
    // linha devolvida por ele de volta aqui.
    atualizado_em: agora,
    deletado_em: null,
  })

  return gravar(linha, contexto)
}

/**
 * Edição (5.7). `id`, `casa_id`, `registrado_por_id` e `criado_em` são
 * imutáveis e vêm da linha local, não da entrada — o servidor tem trigger para
 * isso (13.5), e mandar valor diferente seria pedir recusa.
 */
export async function editarAbastecimento(
  id: string,
  entrada: EntradaDeAbastecimento,
  contexto: ContextoDeEscrita,
): Promise<Abastecimento> {
  const atual = await base.abastecimento.get(id)
  if (atual === undefined) {
    throw new Error(`Abastecimento ${id} não existe na base local`)
  }

  const derivada = derivar(entrada)
  const linha = esquemaAbastecimento.parse({
    ...atual,
    ...entrada,
    litros: derivada.litros,
    preco_litro: derivada.preco_litro,
    atualizado_em: instante(contexto),
  })

  return gravar(linha, contexto)
}

/**
 * Exclusão (5.7), que é sempre soft delete: um update em `deletado_em`.
 *
 * Obrigatório por causa do offline. Delete físico não teria como ser
 * sincronizado — a linha desaparecida de um aparelho é indistinguível da linha
 * que nunca chegou nele — e não existe policy de delete no banco (13.5).
 */
export async function excluirAbastecimento(
  id: string,
  contexto: ContextoDeEscrita,
): Promise<Abastecimento> {
  const atual = await base.abastecimento.get(id)
  if (atual === undefined) {
    throw new Error(`Abastecimento ${id} não existe na base local`)
  }

  const agora = instante(contexto)
  const linha: Abastecimento = {
    ...atual,
    deletado_em: atual.deletado_em ?? agora,
    atualizado_em: agora,
  }

  return gravar(linha, contexto)
}
