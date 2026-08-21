import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

/**
 * Camada 1 da 13.10: Vitest nas funções puras de `dominio/`.
 *
 * Config próprio, e não um campo `test` no `vite.config.ts`, para que o teste
 * de domínio não carregue os plugins de React e Tailwind: o domínio não tem
 * JSX nem CSS, e ambiente `node` sem plugin roda em fração do tempo. As outras
 * duas camadas da 13.10 têm seus próprios comandos — `test:sql` para o harness
 * de PGlite, e Playwright para o fluxo de sync.
 */
export default defineConfig({
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    // Os `.spec.ts` de `testes-e2e/` são do Playwright, camada 3 da 13.10.
    exclude: ['testes-e2e/**', 'node_modules/**'],
  },
})
