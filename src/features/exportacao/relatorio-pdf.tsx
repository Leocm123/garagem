import { Document, Page, StyleSheet, Text, View } from '@react-pdf/renderer'

import {
  formatarDataCurta,
  formatarLitros,
  formatarMes,
  formatarMoeda,
  formatarProporcao,
  noMes,
  ordenarRegistros,
  somarValores,
  type Abastecimento,
  type Casa,
  type Mes,
  type Posto,
  type Usuario,
  type Veiculo,
} from '@/dominio'

/**
 * O relatório mensal em PDF (9.2), gerado no cliente.
 *
 * Este módulo é carregado por `import()` dinâmico. O `@react-pdf/renderer` é
 * grande e serve um botão que a maioria dos meses ninguém toca; deixá-lo no
 * chunk inicial contrariaria o mesmo raciocínio que tirou o client do Supabase
 * de lá.
 *
 * O conteúdo é o da 9.2: cabeçalho com casa e mês, total, quebra por veículo,
 * quebra por pessoa e a tabela completa do período. Sem cor de veículo: a 8.2
 * reserva a paleta para identificar veículo na interface, e no papel a
 * distinção é o nome na linha.
 */

const estilos = StyleSheet.create({
  pagina: { padding: 40, fontSize: 10, color: '#171717' },
  titulo: { fontSize: 18, marginBottom: 2 },
  subtitulo: { fontSize: 10, color: '#525252', marginBottom: 24 },
  total: { fontSize: 26, marginBottom: 2 },
  totalNota: { fontSize: 9, color: '#525252', marginBottom: 24 },
  secao: { fontSize: 11, marginBottom: 6, marginTop: 12 },
  linha: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 3,
    borderBottomWidth: 0.5,
    borderBottomColor: '#e5e5e5',
  },
  cabecalhoDaTabela: {
    flexDirection: 'row',
    paddingVertical: 4,
    borderBottomWidth: 1,
    borderBottomColor: '#171717',
    fontSize: 9,
    color: '#525252',
  },
  celulaData: { width: '12%' },
  celulaVeiculo: { width: '28%' },
  celulaPosto: { width: '28%' },
  celulaLitros: { width: '16%', textAlign: 'right' },
  celulaValor: { width: '16%', textAlign: 'right' },
  rodape: { marginTop: 24, fontSize: 8, color: '#737373' },
})

export type DadosDoRelatorio = {
  casa: Casa | undefined
  mes: Mes
  abastecimentos: readonly Abastecimento[]
  veiculos: readonly Veiculo[]
  usuarios: readonly Usuario[]
  postos: readonly Posto[]
}

export function RelatorioMensal({
  casa,
  mes,
  abastecimentos,
  veiculos,
  usuarios,
  postos,
}: DadosDoRelatorio) {
  const doMes = ordenarRegistros(noMes(abastecimentos, mes))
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

  const nomeDoVeiculo = (id: string) =>
    veiculos.find((item) => item.id === id)?.apelido ?? '—'
  const nomeDoPosto = (id: string | null) =>
    id === null ? '' : (postos.find((item) => item.id === id)?.apelido ?? '')

  return (
    <Document title={`Garagem ${mes}`} author={casa?.nome ?? 'Garagem'}>
      <Page size="A4" style={estilos.pagina}>
        <Text style={estilos.titulo}>{casa?.nome ?? 'Garagem'}</Text>
        <Text style={estilos.subtitulo}>Abastecimentos de {formatarMes(mes)}</Text>

        <Text style={estilos.total}>{formatarMoeda(total)}</Text>
        <Text style={estilos.totalNota}>
          {doMes.length} {doMes.length === 1 ? 'abastecimento' : 'abastecimentos'}
        </Text>

        <Text style={estilos.secao}>Por veículo</Text>
        {porVeiculo.map((linha) => (
          <View key={linha.nome} style={estilos.linha}>
            <Text>
              {linha.nome} ({formatarProporcao(linha.valor, total) ?? '0%'})
            </Text>
            <Text>{formatarMoeda(linha.valor)}</Text>
          </View>
        ))}

        {porPessoa.length > 0 && (
          <>
            <Text style={estilos.secao}>Quem pagou</Text>
            {porPessoa.map((linha) => (
              <View key={linha.nome} style={estilos.linha}>
                <Text>{linha.nome}</Text>
                <Text>{formatarMoeda(linha.valor)}</Text>
              </View>
            ))}
          </>
        )}

        <Text style={estilos.secao}>Abastecimentos</Text>
        <View style={estilos.cabecalhoDaTabela}>
          <Text style={estilos.celulaData}>Data</Text>
          <Text style={estilos.celulaVeiculo}>Veículo</Text>
          <Text style={estilos.celulaPosto}>Posto</Text>
          <Text style={estilos.celulaLitros}>Litros</Text>
          <Text style={estilos.celulaValor}>Valor</Text>
        </View>
        {doMes.map((linha) => (
          <View key={linha.id} style={estilos.linha}>
            <Text style={estilos.celulaData}>{formatarDataCurta(linha.data)}</Text>
            <Text style={estilos.celulaVeiculo}>{nomeDoVeiculo(linha.veiculo_id)}</Text>
            <Text style={estilos.celulaPosto}>{nomeDoPosto(linha.posto_id)}</Text>
            <Text style={estilos.celulaLitros}>
              {linha.litros === null ? '' : formatarLitros(linha.litros)}
            </Text>
            <Text style={estilos.celulaValor}>{formatarMoeda(linha.valor_total)}</Text>
          </View>
        ))}

        <Text style={estilos.rodape}>
          Gerado pelo Garagem. Valores em reais, litros com duas casas.
        </Text>
      </Page>
    </Document>
  )
}
