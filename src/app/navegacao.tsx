import { Button } from '@/ui/button'
import { cn } from '@/ui/utils'

/**
 * A tab bar da 6.1: quatro abas e o botão de ação central em destaque.
 *
 * ```
 * [ Início ]   [ Veículos ]   ( + )   [ Histórico ]   [ Ajustes ]
 * ```
 *
 * **Ajustes é aba, não botão de cabeçalho.** A 6.1 deixava a escolha aberta até
 * a 1.8 e as duas foram exercidas: o canto superior do Início veio primeiro e
 * falhou por um motivo que só o uso mostra — um rótulo de configuração encostado
 * no seletor de mês, escondendo a única coisa que a folha fazia, que era
 * exportar aquele mês. O canto agora é da exportação, e ela vive no Início.
 *
 * O `(+)` é visualmente elevado e fica no meio, onde o polegar alcança sem
 * reposicionar a mão (8.6).
 */

export type Aba = 'inicio' | 'veiculos' | 'historico' | 'ajustes'

const ABAS: { valor: Aba; rotulo: string }[] = [
  { valor: 'inicio', rotulo: 'Início' },
  { valor: 'veiculos', rotulo: 'Veículos' },
  { valor: 'historico', rotulo: 'Histórico' },
  { valor: 'ajustes', rotulo: 'Ajustes' },
]

/**
 * As duas de cada lado do `(+)`, na ordem do diagrama da 6.1. O corte é por
 * índice e não por nome para que a ordem viva só em `ABAS`.
 */
const ANTES = ABAS.slice(0, 2)
const DEPOIS = ABAS.slice(2)

export function TabBar({
  aba,
  aoTrocar,
  aoRegistrar,
  podeRegistrar,
}: {
  aba: Aba
  aoTrocar: (aba: Aba) => void
  aoRegistrar: () => void
  podeRegistrar: boolean
}) {
  return (
    <nav
      aria-label="Navegação principal"
      // `pb-[env(safe-area-inset-bottom)]` mantém a barra acima da faixa de
      // gesto do iPhone, sem o que o último toque cai no sistema.
      className="sticky bottom-0 -mx-6 mt-6 flex items-center justify-around gap-1 border-t bg-background px-4 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
    >
      {ANTES.map((item) => (
        <Item key={item.valor} aba={item} atual={aba} aoTrocar={aoTrocar} />
      ))}

      <Button
        size="icon-lg"
        aria-label="Registrar abastecimento"
        disabled={!podeRegistrar}
        onClick={aoRegistrar}
        className="size-14 shrink-0 -translate-y-3 rounded-full text-2xl shadow-lg"
      >
        +
      </Button>

      {DEPOIS.map((item) => (
        <Item key={item.valor} aba={item} atual={aba} aoTrocar={aoTrocar} />
      ))}
    </nav>
  )
}

function Item({
  aba,
  atual,
  aoTrocar,
}: {
  aba: { valor: Aba; rotulo: string }
  atual: Aba
  aoTrocar: (aba: Aba) => void
}) {
  const ativa = aba.valor === atual
  return (
    <button
      type="button"
      onClick={() => aoTrocar(aba.valor)}
      aria-current={ativa ? 'page' : undefined}
      // Hierarquia por peso, não por cor (8.1).
      className={cn(
        'h-11 w-14 shrink-0 text-xs',
        ativa ? 'font-semibold' : 'text-muted-foreground',
      )}
    >
      {aba.rotulo}
    </button>
  )
}
