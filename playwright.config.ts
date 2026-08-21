import { defineConfig, devices } from '@playwright/test'

/**
 * Camada 3 da 13.10: um fluxo crítico, não cobertura de interface.
 *
 * Roda contra o **build de produção** servido pelo `preview`, e não contra o
 * `dev`. É a única forma de exercitar o service worker: em `dev` ele está
 * desligado de propósito (ver `vite.config.ts`), e sem service worker o teste
 * offline testaria outro app.
 *
 * As variáveis do Supabase apontam para um host que não existe. Nenhuma
 * requisição sai daqui: o teste intercepta tudo e responde com um servidor em
 * memória. O que importa é que a URL seja estável, porque o `supabase-js` deriva
 * dela a chave de armazenamento da sessão.
 */
const PORTA = 4173

export default defineConfig({
  testDir: './testes-e2e',
  fullyParallel: false,
  workers: 1,
  reporter: process.env.CI === undefined ? 'list' : 'dot',
  timeout: 60_000,
  use: {
    baseURL: `http://localhost:${PORTA}`,
    // Mobile-first (seção 2): o alvo é celular, e é nele que os toques e a área
    // de 44px da 8.6 têm que caber.
    ...devices['Pixel 7'],
  },
  webServer: {
    command: `npm run build && npx vite preview --port ${PORTA} --strictPort`,
    url: `http://localhost:${PORTA}`,
    reuseExistingServer: false,
    timeout: 180_000,
    env: {
      VITE_SUPABASE_URL: 'https://teste.supabase.co',
      VITE_SUPABASE_ANON_KEY: 'chave-de-teste',
    },
  },
})
