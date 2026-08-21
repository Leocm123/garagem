import {
  CASAS_DECIMAIS,
  dividirArredondando,
  esquemaAbastecimento,
  esquemaCasa,
  esquemaPosto,
  esquemaUsuario,
  esquemaVeiculo,
  partesDecimais,
  type Abastecimento,
} from '@/dominio'
import type { TabelaEspelhada } from '@/dados/dexie'

/**
 * O mapper de unidades da 13.6: a fronteira onde inteiro vira decimal e
 * vice-versa.
 *
 * O Dexie guarda os inteiros da menor unidade da 4.5 — centavos, mililitros,
 * milirreais, quilômetros. O Postgres guarda os `numeric` da seção 4. **Toda**
 * tradução acontece aqui, em duas funções por tabela: uma para o push, outra
 * para o pull. Nenhum outro lugar do código multiplica ou divide por 100 ou
 * 1000, exceto os formatadores de exibição da 8.5.
 *
 * ### Por que decimal vai e volta como string
 *
 * Porque `numeric` não cabe em `double` sem risco, e porque o caminho
 * `inteiro → número com ponto flutuante → texto` é exatamente o que a 13.8
 * proíbe: `12345 / 100` já é uma operação de float, e é ela que produz
 * `1.2299999999999999` em algum valor infeliz. Montando a string a partir dos
 * dígitos, o valor nunca deixa de ser exato. O Postgres aceita `numeric` como
 * string em JSON, e o PostgREST devolve `numeric` como número ou string
 * conforme a versão, então a leitura aceita os dois.
 *
 * ### O que o cliente nunca manda
 *
 * `atualizado_em` não vai no payload. Quem preenche é o trigger do servidor
 * (13.5), e isso é deliberado: se o cliente mandasse o dele, um relógio
 * adiantado venceria toda edição alheia para sempre. `criado_em` vai, porque a
 * criação pode ter acontecido offline dias antes do push e o trigger de
 * imutabilidade compara com o valor já gravado, que é o mesmo.
 */

/** Linha como o PostgREST a entrega: chaves conhecidas, tipos frouxos. */
type LinhaDoServidor = Record<string, unknown>

/**
 * Inteiro da menor unidade para o texto decimal que o `numeric` aceita.
 * `12345` centavos com 2 casas vira `"123.45"`.
 */
export function paraDecimal(valor: number, casas: number): string {
  const { negativo, inteira, fracao } = partesDecimais(valor, casas, casas)
  const semSinal = casas > 0 ? `${inteira}.${fracao}` : inteira
  return negativo ? `-${semSinal}` : semSinal
}

/**
 * Texto ou número decimal do servidor para o inteiro da menor unidade.
 * `"123.45"` com 2 casas vira `12345`.
 *
 * Fração além das casas da unidade é arredondada pela regra única do domínio,
 * o que na prática não acontece — a escala do `numeric` da seção 4 é a mesma
 * da unidade inteira — mas é o comportamento certo se um dia alguém aumentar a
 * escala de uma coluna no banco e esquecer do cliente.
 */
export function paraInteiro(valor: number | string, casas: number): number {
  const texto = typeof valor === 'number' ? valor.toFixed(casas) : valor.trim()
  const negativo = texto.startsWith('-')
  const [inteira = '0', fracao = ''] = texto.replace(/^[+-]/, '').split('.')

  const digitos = `${inteira}${fracao.padEnd(casas, '0')}`
  const excedente = Math.max(0, fracao.length - casas)
  const bruto = Number(digitos)

  if (!Number.isSafeInteger(bruto)) {
    throw new RangeError(`Valor decimal fora do inteiro seguro: ${texto}`)
  }

  const arredondado =
    excedente === 0 ? bruto : dividirArredondando(bruto, 10 ** excedente)

  return negativo ? -arredondado : arredondado
}

function paraInteiroOuNulo(
  valor: number | string | null | undefined,
  casas: number,
): number | null {
  return valor === null || valor === undefined ? null : paraInteiro(valor, casas)
}

function paraDecimalOuNulo(valor: number | null, casas: number): string | null {
  return valor === null ? null : paraDecimal(valor, casas)
}

// Push: Dexie para Supabase ----------------------------------------------

/**
 * O payload do upsert de `abastecimento`, a única tabela que passa pelo
 * outbox (7.4). `atualizado_em` fica fora de propósito, ver o topo do módulo.
 */
export function abastecimentoParaServidor(
  linha: Abastecimento,
): Record<string, unknown> {
  return {
    id: linha.id,
    casa_id: linha.casa_id,
    veiculo_id: linha.veiculo_id,
    data: linha.data,
    valor_total: paraDecimal(linha.valor_total, CASAS_DECIMAIS.centavos),
    litros: paraDecimalOuNulo(linha.litros, CASAS_DECIMAIS.mililitros),
    preco_litro: paraDecimalOuNulo(
      linha.preco_litro,
      CASAS_DECIMAIS.milirreaisPorLitro,
    ),
    odometro: linha.odometro,
    tanque_cheio: linha.tanque_cheio,
    posto_id: linha.posto_id,
    combustivel: linha.combustivel,
    registrado_por_id: linha.registrado_por_id,
    pagante_id: linha.pagante_id,
    observacao: linha.observacao,
    criado_em: linha.criado_em,
    deletado_em: linha.deletado_em,
  }
}

// Pull: Supabase para Dexie ----------------------------------------------

/**
 * Uma linha de `abastecimento` do servidor, com as unidades convertidas e o
 * schema da 4.5 aplicado.
 *
 * Passar pelo Zod aqui não é cerimônia: é a fronteira onde entra dado que este
 * código não produziu. Linha malformada, coluna nova que ninguém mapeou ou
 * `numeric` com escala inesperada falham aqui, com o id na mensagem, em vez de
 * virarem `NaN` num total do dashboard três telas depois.
 */
export function abastecimentoDoServidor(linha: LinhaDoServidor): Abastecimento {
  return esquemaAbastecimento.parse({
    ...linha,
    valor_total: paraInteiro(
      linha.valor_total as number | string,
      CASAS_DECIMAIS.centavos,
    ),
    litros: paraInteiroOuNulo(
      linha.litros as number | string | null,
      CASAS_DECIMAIS.mililitros,
    ),
    preco_litro: paraInteiroOuNulo(
      linha.preco_litro as number | string | null,
      CASAS_DECIMAIS.milirreaisPorLitro,
    ),
  })
}

/**
 * As outras quatro tabelas espelhadas não têm coluna de dinheiro nem de
 * volume, então o mapper delas é só a validação do schema. `veiculo.meta_mensal`
 * é descartada pelo próprio Zod, que é o que mantém o campo reservado da v2
 * (4.3) fora do alcance da v1.
 */
const MAPEADORES = {
  casa: (linha: LinhaDoServidor) => esquemaCasa.parse(linha),
  usuario: (linha: LinhaDoServidor) => esquemaUsuario.parse(linha),
  veiculo: (linha: LinhaDoServidor) => esquemaVeiculo.parse(linha),
  posto: (linha: LinhaDoServidor) => esquemaPosto.parse(linha),
  abastecimento: abastecimentoDoServidor,
} as const

/** Converte uma linha do servidor para a forma que o Dexie guarda. */
export function doServidor(
  tabela: TabelaEspelhada,
  linha: LinhaDoServidor,
): { id: string; atualizado_em: string } & Record<string, unknown> {
  return MAPEADORES[tabela](linha)
}
