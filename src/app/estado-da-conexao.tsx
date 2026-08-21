import { useRegisterSW } from 'virtual:pwa-register/react'

import { useEstaOnline } from '@/app/usar-conexao'
import { sincronizar } from '@/dados/sync'
import { Button } from '@/ui/button'

/**
 * Os dois avisos de estado da 7.3 e da 13.7: banner de offline e aviso de versão
 * nova.
 *
 * A 7.3 é explícita sobre o que **não** fazer: nunca bloquear o formulário por
 * falta de conexão, e nunca exibir spinner sobre dado que já existe localmente.
 * Daí os dois serem faixas discretas no topo, e não modal nem tela de bloqueio.
 * Estar offline não é erro neste app — é o modo de operação previsto.
 */

export function BannerDeConexao() {
  const online = useEstaOnline()

  if (online) return null

  return (
    <p
      role="status"
      className="rounded-lg bg-muted px-3 py-2 text-xs text-muted-foreground"
    >
      Sem conexão. Seus registros serão enviados depois.
    </p>
  )
}

export function AvisoDeVersaoNova() {
  const {
    needRefresh: [precisaRecarregar],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW() {
      // Voltou a haver service worker novo? Sincronizar agora aproveita a
      // conexão que acabou de existir para buscá-lo.
      void sincronizar().catch(() => {})
    },
  })

  if (!precisaRecarregar) return null

  // Em `autoUpdate` o service worker novo costuma assumir sozinho, e este aviso
  // não aparece. Ele existe para o caso em que a aba fica aberta durante a
  // atualização: sem ele, a pessoa continuaria numa versão que já não existe no
  // servidor sem nenhum sinal.
  return (
    <div className="flex items-center justify-between gap-2 rounded-lg bg-muted px-3 py-2 text-xs">
      <span>Versão nova disponível.</span>
      <Button size="xs" onClick={() => void updateServiceWorker(true)}>
        Recarregar
      </Button>
    </div>
  )
}
