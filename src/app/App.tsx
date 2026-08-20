import { CORES_VEICULO, CORES_VEICULO_LISTA } from '@/ui/cores-veiculo'

const CLASSE_BARRA: Record<string, string> = {
  azul: 'bg-veiculo-azul',
  verde: 'bg-veiculo-verde',
  ambar: 'bg-veiculo-ambar',
  vermelho: 'bg-veiculo-vermelho',
  roxo: 'bg-veiculo-roxo',
  ciano: 'bg-veiculo-ciano',
  rosa: 'bg-veiculo-rosa',
  ardosia: 'bg-veiculo-ardosia',
}

/**
 * Tela provisória da fase 0, só para conferir os tokens da seção 8 nos
 * dois temas: escala de neutros, paleta de veículos aplicada como barra
 * lateral, e alinhamento em coluna dos números tabulares. É substituída
 * pelas telas reais a partir da fase 3.
 */
export default function App() {
  return (
    <main className="mx-auto max-w-md p-6">
      <h1 className="text-2xl font-semibold tracking-tight">Garagem</h1>
      <p className="mt-1 text-sm text-muted-foreground">Fundação. Tokens da seção 8.</p>

      <ul className="mt-6 divide-y divide-border overflow-hidden rounded-lg border bg-card">
        {CORES_VEICULO_LISTA.map((cor, i) => (
          <li key={cor} className="flex items-stretch">
            <span className={`w-1 shrink-0 ${CLASSE_BARRA[cor]}`} aria-hidden />
            <span className="flex flex-1 items-center justify-between px-4 py-3">
              <span className="text-sm">{CORES_VEICULO[cor].rotulo}</span>
              <span className="text-sm font-medium">
                R$ {(1234.5 / (i + 1)).toFixed(2).replace('.', ',')}
              </span>
            </span>
          </li>
        ))}
      </ul>
    </main>
  )
}
