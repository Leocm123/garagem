import type { SupabaseClient } from '@supabase/supabase-js'

/**
 * O client do Supabase, carregado sob demanda e fora do caminho crítico.
 *
 * ### Por que não é um import estático
 *
 * A 1.3 manda registrar mais rápido do que mandar mensagem no WhatsApp, e o
 * cenário real é o posto com sinal ruim. Pela 13.3 a interface nunca lê da rede:
 * ela lê do Dexie. Então o client não precisa existir para a tela desenhar, para
 * o formulário abrir nem para o registro ser gravado — só para sincronizar.
 *
 * Com o `import()` dinâmico, o `@supabase/supabase-js` sai do chunk inicial e
 * vira um chunk próprio, que desce depois da primeira pintura. Medido:
 *
 * | | raw | gzip |
 * |---|---|---|
 * | chunk inicial com o client | 696 kB | 200 kB |
 * | chunk inicial sem o client | 488 kB | 147 kB |
 *
 * Um terço do caminho crítico, sem mexer em nada de autenticação.
 *
 * ### Por que não montar o client sem o Realtime
 *
 * Foi medido também: trocar `supabase-js` por `auth-js` mais `postgrest-js`
 * montados à mão economiza 97 kB raw, 26 kB gzip — o Realtime, o Storage e as
 * Functions, que este app nunca usa. Não vale. O que o `supabase-js` faz nessa
 * costura é injetar o `Authorization` de cada requisição a partir da sessão e
 * refazer isso a cada refresh de token. Errar aí não dá erro visível: dá
 * requisição sem autorização, que a RLS responde com **zero linhas**, e o
 * sintoma é "os dados desapareceram". Vinte e seis quilobytes não pagam esse
 * risco, e o `import()` dinâmico já resolve o problema que motivou a busca.
 *
 * ### Consequência para o service worker
 *
 * O chunk do client **entra no precache** (13.7), e é o certo: ele é necessário
 * em toda abertura para sincronizar, e deixá-lo fora significaria buscá-lo na
 * rede ruim em vez de ler do cache — o oposto do objetivo. O que o precache
 * garante é que nenhuma abertura depois da primeira dependa de rede.
 */
let promessa: Promise<SupabaseClient> | null = null

export function cliente(): Promise<SupabaseClient> {
  promessa ??= import('@/dados/supabase')
    .then((modulo) => modulo.supabase)
    .catch((erro: unknown) => {
      // Falha de carregamento não pode envenenar o cliente para o resto da
      // sessão. Sem este reset, um `import()` que falhou por falta de rede
      // deixaria a promessa rejeitada memoizada, e o app **nunca mais**
      // sincronizaria até ser recarregado — exatamente no aparelho que abriu
      // sem sinal, que é o caso que mais importa.
      promessa = null
      throw erro
    })
  return promessa
}
