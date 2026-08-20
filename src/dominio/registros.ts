import type { Abastecimento } from '@/dominio/esquemas/abastecimento'

/**
 * A forma mínima de linha que os cálculos das seções 5.3, 5.4 e 5.5 precisam,
 * e a ordem canônica em que eles a percorrem.
 *
 * O tipo é derivado de `Abastecimento` com `Pick`, então uma linha do Dexie
 * serve direto, sem adaptação, e uma mudança na entidade aparece aqui como
 * erro de compilação.
 *
 * **Pré-condições de todo cálculo deste domínio**, que a consulta é
 * responsável por garantir:
 *
 * 1. Todos os registros são do **mesmo veículo**. Consumo tanque a tanque
 *    entre veículos diferentes não significa nada
 * 2. Nenhum registro tem `deletado_em` preenchido. Registro excluído
 *    desaparece de toda a interface e de todos os totais (5.7)
 * 3. O recorte de período, quando houver, já foi aplicado
 */
export type RegistroDeCalculo = Pick<
  Abastecimento,
  | 'id'
  | 'data'
  | 'criado_em'
  | 'valor_total'
  | 'litros'
  | 'odometro'
  | 'tanque_cheio'
>

/**
 * Ordem canônica: `data`, depois `criado_em`, depois `id`.
 *
 * `data` é o que define a sequência de abastecimentos. `criado_em` desempata
 * dois registros do mesmo dia pela ordem em que foram lançados, que é a melhor
 * aproximação disponível da ordem real. `id` é o último desempate e existe só
 * para a função ser determinística: sem ele, dois registros idênticos em data e
 * criação poderiam alternar de posição entre execuções e mudar o consumo
 * calculado.
 *
 * Datas em `AAAA-MM-DD` e timestamps ISO em UTC ordenam corretamente como
 * string, então não há conversão de fuso nem aritmética de tempo aqui.
 *
 * Devolve um array novo; a lista recebida não é modificada.
 */
export function ordenarRegistros<T extends RegistroDeCalculo>(
  registros: readonly T[],
): T[] {
  return [...registros].sort((a, b) => {
    if (a.data !== b.data) return a.data < b.data ? -1 : 1
    if (a.criado_em !== b.criado_em) return a.criado_em < b.criado_em ? -1 : 1
    if (a.id !== b.id) return a.id < b.id ? -1 : 1
    return 0
  })
}
