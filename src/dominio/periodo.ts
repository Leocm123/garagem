import { hojeEmSaoPaulo } from '@/dominio/data'
import type { DataIso } from '@/dominio/esquemas/comum'

/**
 * Mês calendário, que é o único período de análise do app.
 *
 * A decisão está na seção 2 — "Período de análise: mês calendário" — e a
 * consequência é que não existe ciclo customizado (seção 10). Isso simplifica
 * tudo: o recorte é um prefixo de string.
 *
 * Um mês é `AAAA-MM`, pelo mesmo motivo de `data` ser `AAAA-MM-DD` (4.5):
 * comparação e ordenação funcionam como texto, e não entra fuso onde não
 * precisa. Quem decide qual é o mês corrente é o fuso fixo da casa (5.6).
 */
export type Mes = string

export function mesDeHoje(agora?: Date): Mes {
  return mesDaData(hojeEmSaoPaulo(agora))
}

export function mesDaData(data: DataIso): Mes {
  return data.slice(0, 7)
}

/** Navegação do seletor de mês do dashboard (6.4). */
export function mesAnterior(mes: Mes): Mes {
  const [ano, numero] = partes(mes)
  return numero === 1 ? escrever(ano - 1, 12) : escrever(ano, numero - 1)
}

export function mesSeguinte(mes: Mes): Mes {
  const [ano, numero] = partes(mes)
  return numero === 12 ? escrever(ano + 1, 1) : escrever(ano, numero + 1)
}

/**
 * Os `quantidade` meses até `mes`, do mais antigo para o mais novo. É a série
 * do gráfico de evolução da 6.4, que mostra os últimos seis.
 */
export function mesesAte(mes: Mes, quantidade: number): Mes[] {
  const meses: Mes[] = []
  let atual = mes
  for (let indice = 0; indice < quantidade; indice += 1) {
    meses.unshift(atual)
    atual = mesAnterior(atual)
  }
  return meses
}

/**
 * O recorte mensal. Como `data` é `AAAA-MM-DD` e o mês é o prefixo dela, o
 * filtro não precisa de aritmética de calendário nem de conversão de fuso.
 */
export function noMes<T extends { data: DataIso }>(
  registros: readonly T[],
  mes: Mes,
): T[] {
  return registros.filter((registro) => registro.data.startsWith(mes))
}

function partes(mes: Mes): [number, number] {
  return [Number(mes.slice(0, 4)), Number(mes.slice(5, 7))]
}

function escrever(ano: number, numero: number): Mes {
  return `${String(ano).padStart(4, '0')}-${String(numero).padStart(2, '0')}`
}
