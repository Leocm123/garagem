import { z } from 'zod'

import { esquemaDataNaoFutura } from '@/dominio/data'
import {
  esquemaData,
  esquemaTimestamp,
  esquemaUuid,
  textoOpcional,
  textoOpcionalDeEntrada,
} from '@/dominio/esquemas/comum'
import {
  esquemaCombustivel,
  type PapelUsuario,
} from '@/dominio/esquemas/enums'

/**
 * Limites da 4.5 traduzidos para as unidades inteiras da mesma seção. Cada
 * teto é o maior valor que o `numeric` do Postgres aceita, para que o
 * formulário recuse antes de o banco recusar.
 */
export const LIMITES_DE_ABASTECIMENTO = {
  /** `numeric(10,2)`, maior que 0 e no máximo `R$ 99.999,99`. */
  valor_total: { minimo: 1, maximo: 9_999_999 },
  /** `numeric(8,3)`, maior que 0 se informado. Até `99999,999 L`. */
  litros: { minimo: 1, maximo: 99_999_999 },
  /** `numeric(6,3)`, maior que 0 se informado. Até `R$ 999,999/L`. */
  preco_litro: { minimo: 1, maximo: 999_999 },
  /** `integer`, de 0 a 9.999.999 km. */
  odometro: { minimo: 0, maximo: 9_999_999 },
} as const

const esquemaValorTotal = z
  .int()
  .min(LIMITES_DE_ABASTECIMENTO.valor_total.minimo, {
    error: 'O valor precisa ser maior que zero',
  })
  .max(LIMITES_DE_ABASTECIMENTO.valor_total.maximo)

const esquemaLitros = z
  .int()
  .min(LIMITES_DE_ABASTECIMENTO.litros.minimo)
  .max(LIMITES_DE_ABASTECIMENTO.litros.maximo)
  .nullable()

const esquemaPrecoLitro = z
  .int()
  .min(LIMITES_DE_ABASTECIMENTO.preco_litro.minimo)
  .max(LIMITES_DE_ABASTECIMENTO.preco_litro.maximo)
  .nullable()

const esquemaOdometro = z
  .int()
  .min(LIMITES_DE_ABASTECIMENTO.odometro.minimo)
  .max(LIMITES_DE_ABASTECIMENTO.odometro.maximo)
  .nullable()

/**
 * Seção 4.5, a entidade central, espelho da linha do banco.
 *
 * Todos os numéricos são inteiros na menor unidade (`valor_total` em centavos,
 * `litros` em mililitros, `preco_litro` em milirreais por litro, `odometro` em
 * quilômetros). Quem traduz de e para o `numeric` do Postgres é o mapper do
 * sync (13.6), e mais ninguém.
 *
 * `data` aqui é só data válida, **sem** a regra de data não futura: este
 * schema também valida o que volta do servidor, e um registro antigo precisa
 * atravessar o pull mesmo que o relógio de alguém esteja errado. A regra 5.6 é
 * de entrada e vive em `esquemaEntradaDeAbastecimento`.
 */
export const esquemaAbastecimento = z.object({
  id: esquemaUuid,
  casa_id: esquemaUuid,
  veiculo_id: esquemaUuid,
  data: esquemaData,
  valor_total: esquemaValorTotal,
  litros: esquemaLitros,
  preco_litro: esquemaPrecoLitro,
  odometro: esquemaOdometro,
  tanque_cheio: z.boolean(),
  posto_id: esquemaUuid.nullable(),
  combustivel: esquemaCombustivel.nullable(),
  registrado_por_id: esquemaUuid,
  pagante_id: esquemaUuid,
  observacao: textoOpcional(280),
  criado_em: esquemaTimestamp,
  atualizado_em: esquemaTimestamp,
  deletado_em: esquemaTimestamp.nullable(),
})
export type Abastecimento = z.infer<typeof esquemaAbastecimento>

/**
 * Entrada do formulário da 6.5. Só os campos que a pessoa preenche: `id`,
 * `casa_id`, `registrado_por_id` e os timestamps são responsabilidade da
 * camada de escrita local (13.6), e `registrado_por_id` é imutável depois da
 * criação (4.5).
 *
 * Aqui a data é a da 5.6: futura é bloqueada, retroativa é livre.
 *
 * `preco_litro` aparece porque a 5.1 permite digitar preço em vez de litros. O
 * que vai para o banco é o resultado de `derivar` (`derivacao.ts`), nunca
 * estes três campos crus.
 */
export const esquemaEntradaDeAbastecimento = z.object({
  veiculo_id: esquemaUuid,
  data: esquemaDataNaoFutura,
  valor_total: esquemaValorTotal,
  litros: esquemaLitros,
  preco_litro: esquemaPrecoLitro,
  odometro: esquemaOdometro,
  tanque_cheio: z.boolean(),
  posto_id: esquemaUuid.nullable(),
  combustivel: esquemaCombustivel.nullable(),
  pagante_id: esquemaUuid,
  observacao: textoOpcionalDeEntrada(280),
})
export type EntradaDeAbastecimento = z.infer<typeof esquemaEntradaDeAbastecimento>

/** Registro excluído desaparece de toda a interface e dos totais (5.7). */
export function abastecimentoEstaAtivo(
  abastecimento: Pick<Abastecimento, 'deletado_em'>,
): boolean {
  return abastecimento.deletado_em === null
}

/**
 * Quem pode editar e excluir (5.7): o autor ou qualquer admin. A regra de
 * verdade é a policy `alterar` da 13.5; esta função existe para a tela não
 * oferecer um botão que o banco vai recusar.
 */
export function podeAlterarAbastecimento(
  abastecimento: Pick<Abastecimento, 'registrado_por_id'>,
  usuario: { id: string; papel: PapelUsuario },
): boolean {
  return (
    abastecimento.registrado_por_id === usuario.id || usuario.papel === 'admin'
  )
}
