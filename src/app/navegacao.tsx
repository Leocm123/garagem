import { Button } from '@/ui/button'
import { cn } from '@/ui/utils'

/**
 * A tab bar da 6.1: três abas e o botão de ação central em destaque.
 *
 * ```
 * [ Início ]   [ Veículos ]   ( + )   [ Histórico ]   [ Ajustes ]
 * ```
 *
 * Ajustes vive no canto superior do Início, que a 6.1 permite explicitamente, e
 * a tela dela (6.8) é da fase 5. O `(+)` é visualmente elevado e fica no meio,
 * onde o polegar alcança sem reposicionar a mão (8.6).
 */

export type Aba = 'inicio' | 'veiculos' | 'historico'

const ABAS: { valor: Aba; rotulo: string }[] = [
  { valor: 'inicio', rotulo: 'Início' },
  { valor: 'veiculos', rotulo: 'Veículos' },
  { valor: 'historico', rotulo: 'Histórico' },
]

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
  const [inicio, veiculos, historico] = ABAS

  return (
    <nav
      aria-label="Navegação principal"
      // `pb-[env(safe-area-inset-bottom)]` mantém a barra acima da faixa de
      // gesto do iPhone, sem o que o último toque cai no sistema.
      className="sticky bottom-0 -mx-6 mt-6 flex items-center justify-around gap-1 border-t bg-background px-4 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
    >
      <Item aba={inicio} atual={aba} aoTrocar={aoTrocar} />
      <Item aba={veiculos} atual={aba} aoTrocar={aoTrocar} />

      <Button
        size="icon-lg"
        aria-label="Registrar abastecimento"
        disabled={!podeRegistrar}
        onClick={aoRegistrar}
        className="size-14 shrink-0 -translate-y-3 rounded-full text-2xl shadow-lg"
      >
        +
      </Button>

      <Item aba={historico} atual={aba} aoTrocar={aoTrocar} />
      <span className="w-14" aria-hidden />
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
