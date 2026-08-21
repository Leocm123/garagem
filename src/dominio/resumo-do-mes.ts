import { somarValores } from '@/dominio/custo'
import type { Abastecimento } from '@/dominio/esquemas/abastecimento'
import type { Usuario } from '@/dominio/esquemas/usuario'
import type { Veiculo } from '@/dominio/esquemas/veiculo'
import {
  formatarMesCurto,
  formatarMoeda,
  formatarProporcao,
} from '@/dominio/formato'
import { noMes, type Mes } from '@/dominio/periodo'

/**
 * O resumo do mês para WhatsApp (9.1), como texto puro.
 *
 * Esta é a funcionalidade que a especificação chama de ponte de transição: ela
 * existe para sair do grupo de WhatsApp sem atrito social, mandando no grupo o
 * mesmo resumo que antes era digitado à mão. Por isso o formato é fixo e
 * copiado da 9.1 linha por linha, e por isso ele é função pura com teste de
 * igualdade exata — o texto **é** o contrato.
 *
 * ```
 * Abastecimentos de agosto/2026
 *
 * Total: R$ 1.240,50 em 8 abastecimentos
 *
 * Civic do pai: R$ 520,00 (42%)
 * Onix da mãe: R$ 380,50 (31%)
 * Gol: R$ 240,00 (19%)
 * Moto: R$ 100,00 (8%)
 *
 * Quem pagou:
 * Leonardo: R$ 640,00
 * Pai: R$ 600,50
 * ```
 *
 * Três coisas que o formato da 9.1 não dizia e que aqui estão decididas, porque
 * o exemplo tinha números redondos e a realidade não tem:
 *
 * 1. **Ordem decrescente por valor**, nas duas listas. O exemplo está nessa
 *    ordem e é a mesma da quebra por veículo do dashboard (6.4)
 * 2. **Só quem teve gasto no mês entra.** Veículo sem abastecimento no período
 *    não vira linha de `R$ 0,00`, e veículo arquivado que teve gasto continua
 *    aparecendo, coerente com a 5.8
 * 3. **Os percentuais podem não somar exatamente 100%.** Cada linha é
 *    arredondada sozinha para inteiro, então quatro veículos podem dar 99% ou
 *    101%. A alternativa seria forçar o fechamento distribuindo a sobra numa das
 *    linhas, o que faria uma delas exibir um percentual que não é o dela. Numa
 *    mensagem de WhatsApp, percentual que não corresponde ao próprio valor é
 *    pior do que uma coluna que soma 101
 *
 * Mês sem abastecimento devolve `null`: não há resumo do que não aconteceu, e o
 * botão que compartilharia isso não tem o que compartilhar.
 */
export function resumoDoMes(
  mes: Mes,
  abastecimentos: readonly Abastecimento[],
  veiculos: readonly Veiculo[],
  usuarios: readonly Usuario[],
): string | null {
  const doMes = noMes(abastecimentos, mes)
  if (doMes.length === 0) return null

  const total = somarValores(doMes)

  const porVeiculo = veiculos
    .map((veiculo) => ({
      nome: veiculo.apelido,
      valor: somarValores(doMes.filter((linha) => linha.veiculo_id === veiculo.id)),
    }))
    .filter((linha) => linha.valor > 0)
    .sort((a, b) => b.valor - a.valor)

  const porPessoa = usuarios
    .map((usuario) => ({
      nome: usuario.nome,
      valor: somarValores(doMes.filter((linha) => linha.pagante_id === usuario.id)),
    }))
    .filter((linha) => linha.valor > 0)
    .sort((a, b) => b.valor - a.valor)

  const partes = [
    `Abastecimentos de ${formatarMesCurto(mes)}`,
    '',
    `Total: ${formatarMoeda(total)} em ${doMes.length} ${
      doMes.length === 1 ? 'abastecimento' : 'abastecimentos'
    }`,
    '',
    ...porVeiculo.map(
      (linha) =>
        `${linha.nome}: ${formatarMoeda(linha.valor)} (${formatarProporcao(linha.valor, total) ?? '0%'})`,
    ),
  ]

  if (porPessoa.length > 0) {
    partes.push('', 'Quem pagou:')
    for (const linha of porPessoa) {
      partes.push(`${linha.nome}: ${formatarMoeda(linha.valor)}`)
    }
  }

  return partes.join('\n')
}
