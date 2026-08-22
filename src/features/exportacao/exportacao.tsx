import { useState } from 'react'

import {
  formatarMes,
  resumoDoMes,
  type Abastecimento,
  type Casa,
  type Mes,
  type Posto,
  type Usuario,
  type Veiculo,
} from '@/dominio'
import { Button } from '@/ui/button'

/**
 * As duas exportações da seção 9, abertas pelo canto superior do Início.
 *
 * **Não é parte de Ajustes.** Ela esteve na lista da 6.8 até a 1.8, e o uso
 * mostrou que não pertence ali: o resumo e o PDF são do mês que está no seletor
 * do dashboard, logo abaixo do botão, e configuração é o que se faz uma vez e
 * não se procura de novo. A 6.1 tem a divisão — configuração é rara e
 * navegacional, exportação é frequente e contextual ao que está na tela — e é
 * por isso que este componente recebe `mes` e mora no cabeçalho do Início, não
 * numa aba.
 *
 * O resumo do WhatsApp tem prioridade alta na v1 por um motivo que não é
 * técnico: ele é a ponte para sair do grupo sem atrito social (9.1). Enquanto
 * alguém precisar digitar o resumo à mão no grupo, o grupo continua sendo o
 * lugar onde a informação mora.
 */

type Props = {
  mes: Mes
  casa: Casa | undefined
  abastecimentos: readonly Abastecimento[]
  veiculos: readonly Veiculo[]
  usuarios: readonly Usuario[]
  postos: readonly Posto[]
}

export function Exportacao({
  mes,
  casa,
  abastecimentos,
  veiculos,
  usuarios,
  postos,
}: Props) {
  const [aviso, setAviso] = useState<string | null>(null)
  const [gerando, setGerando] = useState(false)

  const texto = resumoDoMes(mes, abastecimentos, veiculos, usuarios)

  /**
   * Web Share API, com cópia para a área de transferência como alternativa.
   *
   * `navigator.share` só existe em contexto seguro e, no desktop, quase nunca. A
   * alternativa não é um erro: é o mesmo resultado por outro caminho, e a pessoa
   * cola no grupo do mesmo jeito.
   */
  async function compartilhar() {
    if (texto === null) return

    try {
      if (typeof navigator.share === 'function') {
        await navigator.share({ text: texto })
        return
      }
      await navigator.clipboard.writeText(texto)
      setAviso('Resumo copiado. Cole no grupo.')
    } catch (falha) {
      // Cancelar o compartilhamento chega aqui como erro, e cancelar não é
      // falha: só avisa quem não conseguiu por outro motivo.
      // `instanceof Error` está certo aqui, e é o único lugar em que ele
      // aparece fora da 13.8: `navigator.share` rejeita com `DOMException`, que
      // **é** instância de `Error` (verificado em `dados/erro.test.ts`). E o que
      // interessa é o `name`, não a mensagem — cancelar não é falha.
      if (falha instanceof Error && falha.name === 'AbortError') return
      setAviso('Não deu para compartilhar. Selecione o texto abaixo e copie.')
    }
  }

  /**
   * O PDF é gerado por `import()` dinâmico: o `@react-pdf/renderer` é grande e
   * serve um botão que a maioria dos meses ninguém toca.
   */
  async function baixarPdf() {
    setGerando(true)
    setAviso(null)
    try {
      const [{ pdf }, { RelatorioMensal }] = await Promise.all([
        import('@react-pdf/renderer'),
        import('@/features/exportacao/relatorio-pdf'),
      ])

      const arquivo = await pdf(
        <RelatorioMensal
          casa={casa}
          mes={mes}
          abastecimentos={abastecimentos}
          veiculos={veiculos}
          usuarios={usuarios}
          postos={postos}
        />,
      ).toBlob()

      const url = URL.createObjectURL(arquivo)
      const link = document.createElement('a')
      link.href = url
      link.download = `garagem-${mes}.pdf`
      link.click()
      URL.revokeObjectURL(url)
    } catch {
      setAviso('Não deu para gerar o PDF.')
    } finally {
      setGerando(false)
    }
  }

  return (
    <section className="flex flex-col gap-3">
      <div>
        <h3 className="text-sm font-medium">Exportar {formatarMes(mes)}</h3>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {texto === null
            ? 'Nada para exportar: nenhum abastecimento neste mês.'
            : 'O resumo vai no formato que o grupo já conhece.'}
        </p>
      </div>

      <div className="flex gap-2">
        <Button
          size="lg"
          className="h-11 flex-1"
          disabled={texto === null}
          onClick={() => void compartilhar()}
        >
          Resumo do mês
        </Button>
        <Button
          variant="outline"
          size="lg"
          className="h-11"
          disabled={texto === null || gerando}
          onClick={() => void baixarPdf()}
        >
          {gerando ? 'Gerando…' : 'PDF'}
        </Button>
      </div>

      {aviso !== null && <p className="text-xs text-muted-foreground">{aviso}</p>}

      {texto !== null && (
        // Pré-visualização, que também é a saída manual quando não há Share API
        // nem área de transferência: dá para selecionar e copiar daqui.
        <pre className="overflow-x-auto rounded-lg bg-muted p-3 text-xs whitespace-pre-wrap">
          {texto}
        </pre>
      )}
    </section>
  )
}
