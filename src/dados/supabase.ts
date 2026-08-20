import { createClient } from '@supabase/supabase-js'

/**
 * Client único do Supabase (13.12).
 *
 * Quem usa este módulo: a camada de sync em `src/dados/sync/` e o fluxo de
 * autenticação. Componente nenhum. A regra inviolável da 13.3 é que a
 * interface nunca lê da rede: todo componente lê do Dexie via useLiveQuery, e
 * é o sync que escreve no Dexie.
 *
 * A chave `anon` é pública por natureza e vai no bundle sem problema. A
 * segurança vem inteiramente da RLS, não do sigilo da chave (13.4). Nenhuma
 * chave de service role deve existir neste projeto, já que não há backend.
 */

const url = import.meta.env.VITE_SUPABASE_URL
const chaveAnon = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!url || !chaveAnon) {
  throw new Error(
    'Faltam VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY. Copie .env.example para .env.local e preencha.',
  )
}

export const supabase = createClient(url, chaveAnon, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    // O login com Google volta para o app com o código na URL, e é aqui que
    // ele é trocado por sessão.
    detectSessionInUrl: true,
    // PKCE é o fluxo correto para SPA: não expõe token no fragmento da URL.
    flowType: 'pkce',
  },
})
