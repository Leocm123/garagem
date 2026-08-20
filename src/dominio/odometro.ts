import type { DataIso } from '@/dominio/esquemas/comum'
import { ordenarRegistros, type RegistroDeCalculo } from '@/dominio/registros'
import type { Quilometros } from '@/dominio/unidades'

/**
 * Regra 5.5: validações do odômetro.
 *
 * As duas são **avisos, nunca bloqueios**. A 5.5 item 3 é explícita: registro
 * fora de ordem cronológica e erro de digitação são legítimos, e quem está
 * abastecendo sabe mais que o app. Por isso este módulo não tem nada que
 * pareça um erro de validação — devolve o aviso, e a tela oferece "Corrigir" e
 * "Salvar assim mesmo".
 *
 * O aviso também não vai para o schema Zod de propósito: no Zod ele viraria
 * `issue`, e `issue` reprova o `parse`, que é justamente o que a regra proíbe.
 */

/** Diferença que dispara o aviso da 5.5 item 2. */
export const LIMITE_DE_SALTO_KM = 2000

export type AvisoDeOdometro =
  | {
      tipo: 'regressivo'
      informado: Quilometros
      /** Odômetro do último registro anterior do mesmo veículo. */
      anterior: Quilometros
    }
  | {
      tipo: 'salto'
      informado: Quilometros
      anterior: Quilometros
      /** Sempre maior que `LIMITE_DE_SALTO_KM`. */
      diferenca: Quilometros
    }

/**
 * O aviso da 5.5, ou `null` quando não há o que avisar.
 *
 * Sem odômetro informado, ou sem registro anterior com odômetro, não há
 * comparação possível e não há aviso: o primeiro odômetro da vida do veículo é
 * sempre legítimo.
 *
 * Os dois casos são exclusivos e `regressivo` tem prioridade. Um valor menor
 * que o anterior por mais de 2000 km é a mesma digitação errada, e dois avisos
 * sobre o mesmo campo violariam a 8.6 ("nenhum modal com mais de uma
 * decisão"). "Maior que 2000 km" é estrito: exatamente 2000 não avisa.
 */
export function avisoDeOdometro(
  informado: Quilometros | null,
  anterior: Quilometros | null,
): AvisoDeOdometro | null {
  if (informado === null || anterior === null) return null

  if (informado < anterior) {
    return { tipo: 'regressivo', informado, anterior }
  }

  const diferenca = informado - anterior
  if (diferenca > LIMITE_DE_SALTO_KM) {
    return { tipo: 'salto', informado, anterior, diferenca }
  }

  return null
}

/**
 * O odômetro do "último abastecimento anterior do mesmo veículo" (5.5), ou
 * `null` quando não existe nenhum.
 *
 * "Anterior" é pela ordem canônica de `registros.ts`, e registro do **mesmo
 * dia** conta como anterior: no formulário aberto hoje, um abastecimento
 * lançado hoje mais cedo é a referência mais próxima que existe.
 *
 * `ignorarId` serve para a edição (5.7): ao reabrir um registro, ele não pode
 * ser o próprio anterior de si mesmo.
 */
export function odometroAnterior(
  registros: readonly RegistroDeCalculo[],
  data: DataIso,
  ignorarId?: string,
): Quilometros | null {
  const candidatos = ordenarRegistros(
    registros.filter(
      (registro) =>
        registro.odometro !== null &&
        registro.data <= data &&
        registro.id !== ignorarId,
    ),
  )

  const ultimo = candidatos.at(-1)
  return ultimo === undefined ? null : ultimo.odometro
}
