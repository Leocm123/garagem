import type { RegistroDeCalculo } from '@/dominio/registros'

/**
 * Fábrica de registro para os testes dos cálculos. **Só de teste**: não é
 * importada por nenhum módulo do domínio nem da interface, e não sai no
 * `index.ts`.
 *
 * Existe para que cada caso de teste mostre apenas o que importa nele — o
 * odômetro, o litro, o cheio — em vez de repetir sete campos que não
 * participam da regra sendo verificada.
 *
 * O `id` sai de um contador crescente, então dois registros criados na mesma
 * data e no mesmo instante desempatam na ordem em que foram escritos no teste,
 * que é a ordem que quem lê o teste espera. Ver a ordem canônica em
 * `registros.ts`.
 */
let sequencia = 0

export function registro(
  campos: Partial<RegistroDeCalculo> = {},
): RegistroDeCalculo {
  sequencia += 1
  const data = campos.data ?? '2026-06-01'
  return {
    id: `40000000-0000-4000-8000-${String(sequencia).padStart(12, '0')}`,
    data,
    criado_em: `${data}T12:00:00.000Z`,
    valor_total: 10000,
    litros: null,
    odometro: null,
    tanque_cheio: false,
    ...campos,
  }
}

/** Cheio com odômetro: o que abre e fecha intervalo de consumo (5.3). */
export function cheio(
  data: string,
  odometro: number | null,
  litros: number | null,
): RegistroDeCalculo {
  return registro({ data, odometro, litros, tanque_cheio: true })
}

/** Parcial: entra no custo e torna o intervalo aproximado (5.3). */
export function parcial(
  data: string,
  odometro: number | null,
  litros: number | null,
): RegistroDeCalculo {
  return registro({ data, odometro, litros, tanque_cheio: false })
}
