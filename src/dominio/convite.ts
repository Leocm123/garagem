/**
 * O lado do convidado da 5.10: extrair o token de um link e traduzir a recusa
 * da `aceitar_convite` em frase para quem recebeu o link.
 *
 * As duas funções são puras e ficam aqui por isso. Elas são o único lugar do
 * projeto que interpreta a mensagem de erro de uma função do banco, e é uma
 * dependência que precisa estar declarada em um lugar só: se a
 * `aceitar_convite` mudar o texto de um `raise`, é aqui que quebra, com teste
 * apontando para a linha.
 *
 * **Por que interpretar texto e não código de erro.** A `aceitar_convite` usa
 * `raise exception` sem `errcode`, então tudo chega como `P0001`. Distinguir os
 * motivos por código exigiria mudar a função e a migration; distinguir por
 * texto exige que este arquivo e a função concordem. A segunda é mais frágil e
 * muito mais barata, e o custo do erro é baixo: motivo não reconhecido cai numa
 * frase genérica que ainda diz o que fazer.
 */

/** Os quatro motivos que a `aceitar_convite` distingue, mais o desconhecido. */
export type MotivoDaRecusa =
  | 'invalido'
  | 'expirado'
  | 'usado'
  | 'ja-tem-casa'
  | 'desconhecido'

/**
 * O comprimento mínimo do token, que é a restrição `convite_token_ck` do banco.
 * Serve para não chamar a função com algo que obviamente não é token — colar o
 * link errado é mais comum que o token ser inválido.
 */
const TAMANHO_MINIMO_DO_TOKEN = 32

/** O nome do parâmetro no link que o admin compartilha (5.10). */
export const PARAMETRO_DE_CONVITE = 'convite'

/**
 * Aceita o link inteiro ou só o token, porque as duas coisas chegam por
 * WhatsApp: quem recebe às vezes cola a URL e às vezes cola o pedaço depois do
 * `=`. Devolve `null` quando não há nada que possa ser um token, e aí a tela
 * pede o link de novo sem incomodar o servidor.
 */
export function tokenDoTexto(entrada: string): string | null {
  const limpo = entrada.trim()
  if (limpo === '') return null

  const doParametro = limpo.match(
    new RegExp(`[?&]${PARAMETRO_DE_CONVITE}=([^&#\\s]+)`),
  )
  const candidato = (doParametro?.[1] ?? limpo).trim()

  // Um link colado sem o parâmetro cai aqui como "candidato" cheio de barras e
  // dois-pontos. Não é token, e mandar para o banco só produziria "inválido"
  // quando o problema real é o link errado.
  if (/[\s/:?#&]/.test(candidato)) return null
  if (candidato.length < TAMANHO_MINIMO_DO_TOKEN) return null

  return candidato
}

/**
 * O motivo, a partir da mensagem que a `aceitar_convite` levanta.
 *
 * A ordem importa: "Convite já utilizado" e "Convite inválido" compartilham a
 * palavra "convite", então o casamento é pelo termo que distingue.
 */
export function motivoDaRecusa(mensagem: string): MotivoDaRecusa {
  const texto = mensagem.toLowerCase()

  if (texto.includes('já pertence')) return 'ja-tem-casa'
  if (texto.includes('já utilizado')) return 'usado'
  if (texto.includes('expirado')) return 'expirado'
  if (texto.includes('inválido')) return 'invalido'
  return 'desconhecido'
}

/**
 * A frase que o convidado lê.
 *
 * Cada uma diz o que aconteceu e o que fazer, porque quem recebeu o link não
 * tem como saber o que é um token nem por que ele expirou — e a única ação
 * possível em três dos quatro casos é pedir um link novo a quem convidou. Isso
 * está escrito na frase em vez de deixado implícito.
 */
export function textoDaRecusa(motivo: MotivoDaRecusa): string {
  switch (motivo) {
    case 'invalido':
      return 'Esse link de convite não é válido. Confira se ele foi copiado inteiro e peça outro a quem te convidou.'
    case 'expirado':
      return 'Esse convite venceu: os links valem 7 dias. Peça um novo a quem te convidou.'
    case 'usado':
      return 'Esse convite já foi usado. Cada link serve uma vez só, então peça outro a quem te convidou.'
    case 'ja-tem-casa':
      return 'Você já faz parte de uma casa, e cada pessoa pertence a uma só. Não é preciso aceitar convite.'
    case 'desconhecido':
      return 'Não foi possível aceitar o convite agora. Confira sua conexão e tente de novo.'
  }
}
