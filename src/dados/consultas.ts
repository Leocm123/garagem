import { useMemo } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'

import { base } from '@/dados/dexie'
import {
  abastecimentoEstaAtivo,
  ordenarRegistros,
  usuarioEstaAtivo,
  veiculoEstaAtivo,
  type Abastecimento,
  type Casa,
  type Posto,
  type Usuario,
  type Veiculo,
} from '@/dominio'

/**
 * As consultas da interface, todas contra o Dexie (13.3).
 *
 * A regra inviolável: nenhum componente lê da rede. Estes hooks são a única
 * porta de dado das telas, e `useLiveQuery` faz a interface reagir sozinha
 * quando o sync escreve. Não existe spinner sobre dado que já está aqui (7.3).
 *
 * O filtro de linha morta — `deletado_em`, `arquivado_em`, `removido_em` — é em
 * memória, e não por índice, porque o IndexedDB não indexa `null` (ver
 * `dexie.ts`). Para a escala desta casa isso é irrelevante, e o que se ganha é
 * que a regra da 5.7 fica escrita em código legível em vez de embutida na forma
 * de um índice.
 */

/** Veículos ativos, na ordem em que o seletor da 6.5 os mostra. */
export function useVeiculosAtivos(): Veiculo[] | undefined {
  return useLiveQuery(async () => {
    const veiculos = await base.veiculo.toArray()
    return veiculos
      .filter(veiculoEstaAtivo)
      .sort((a, b) => a.apelido.localeCompare(b.apelido, 'pt-BR'))
  }, [])
}

/** Todos os veículos, inclusive arquivados, para a lista da 6.6. */
export function useTodosOsVeiculos(): Veiculo[] | undefined {
  return useLiveQuery(() => base.veiculo.toArray(), [])
}

/**
 * Todos os postos, inclusive arquivados, para o gerenciamento da 6.8.
 *
 * Separado de `usePostosOrdenados` porque as duas telas querem coisas
 * diferentes: o seletor da 6.5 quer o que dá para escolher agora, e o
 * gerenciamento quer o que existe — inclusive o posto arquivado, que precisa
 * estar visível para poder ser desarquivado.
 *
 * A ordem é alfabética e não por uso: aqui a pergunta é "onde está o posto
 * chamado X", e para isso frequência de uso só faz a lista dançar.
 */
export function useTodosOsPostos(): Posto[] | undefined {
  return useLiveQuery(async () => {
    const postos = await base.posto.toArray()
    return postos.sort((a, b) => a.apelido.localeCompare(b.apelido, 'pt-BR'))
  }, [])
}

export function useUsuariosAtivos(): Usuario[] | undefined {
  return useLiveQuery(async () => {
    const usuarios = await base.usuario.toArray()
    return usuarios.filter(usuarioEstaAtivo)
  }, [])
}

/**
 * A ordem do seletor de posto da 5.9: favoritos primeiro, depois os demais por
 * frequência de uso, e o desempate por apelido para a lista não dançar.
 */
export function usePostosOrdenados(): Posto[] | undefined {
  return useLiveQuery(async () => {
    const [postos, abastecimentos] = await Promise.all([
      base.posto.toArray(),
      base.abastecimento.toArray(),
    ])

    const usos = new Map<string, number>()
    for (const linha of abastecimentos) {
      if (linha.posto_id === null || !abastecimentoEstaAtivo(linha)) continue
      usos.set(linha.posto_id, (usos.get(linha.posto_id) ?? 0) + 1)
    }

    return postos
      .filter((posto) => posto.arquivado_em === null)
      .sort((a, b) => {
        if (a.favorito !== b.favorito) return a.favorito ? -1 : 1
        const diferenca = (usos.get(b.id) ?? 0) - (usos.get(a.id) ?? 0)
        if (diferenca !== 0) return diferenca
        return a.apelido.localeCompare(b.apelido, 'pt-BR')
      })
  }, [])
}

/**
 * O veículo que este usuário abasteceu por último, que é o pré-preenchimento da
 * 6.5. **Por este usuário**, não pela casa: quem dirige o mesmo carro todo dia
 * abre o formulário já com ele escolhido.
 */
export function useUltimoVeiculoDoUsuario(
  usuarioId: string,
): string | null | undefined {
  return useLiveQuery(async () => {
    const registros = await base.abastecimento.toArray()
    const doUsuario = registros.filter(
      (linha) =>
        linha.registrado_por_id === usuarioId && abastecimentoEstaAtivo(linha),
    )

    return ordenarRegistros(doUsuario).at(-1)?.veiculo_id ?? null
  }, [usuarioId])
}

/** Os registros ativos de um veículo, que é o recorte que os cálculos exigem. */
export function useAbastecimentosDoVeiculo(
  veiculoId: string | null,
): Abastecimento[] | undefined {
  return useLiveQuery(async () => {
    if (veiculoId === null) return []
    const registros = await base.abastecimento
      .where('veiculo_id')
      .equals(veiculoId)
      .toArray()
    return registros.filter(abastecimentoEstaAtivo)
  }, [veiculoId])
}

/** Os mais recentes primeiro, para a lista da 6.4 e o histórico da 6.7. */
export function useAbastecimentosRecentes(quantidade: number): Abastecimento[] | undefined {
  return useLiveQuery(async () => {
    const registros = await base.abastecimento.toArray()
    return ordenarRegistros(registros.filter(abastecimentoEstaAtivo))
      .reverse()
      .slice(0, quantidade)
  }, [quantidade])
}

/**
 * Os registros com operação pendente no outbox, para o indicador discreto de
 * não sincronizado na linha do histórico (7.3).
 */
export function useIdsPendentes(): Set<string> {
  const ids = useLiveQuery(async () => {
    const fila = await base.outbox.toArray()
    return fila.map((operacao) => String(operacao.payload.id))
  }, [])

  return useMemo(() => new Set(ids ?? []), [ids])
}

/** A linha do usuário logado, que é o critério de "pertence a uma casa" (6.2). */
export function useUsuarioLogado(idDeAuth: string | null): Usuario | null | undefined {
  return useLiveQuery(async () => {
    if (idDeAuth === null) return null
    const usuario = await base.usuario.get(idDeAuth)
    if (usuario === undefined || !usuarioEstaAtivo(usuario)) return null
    return usuario
  }, [idDeAuth])
}

/**
 * Todos os registros ativos da casa.
 *
 * O dashboard (6.4) precisa de vários meses ao mesmo tempo — o total do mês, o
 * do mês anterior para a variação, e seis meses para o gráfico — e o histórico
 * (6.7) precisa da série inteira para agrupar. Carregar tudo e recortar em
 * memória é o mais simples, e na escala desta casa é irrelevante: quatro
 * pessoas produzem algumas centenas de linhas por ano.
 */
export function useAbastecimentosAtivos(): Abastecimento[] | undefined {
  return useLiveQuery(async () => {
    const registros = await base.abastecimento.toArray()
    return registros.filter(abastecimentoEstaAtivo)
  }, [])
}

/** A casa, que é uma linha só. O nome dela vai no cabeçalho do PDF (9.2). */
export function useCasa(): Casa | undefined {
  return useLiveQuery(async () => (await base.casa.toArray())[0], [])
}
