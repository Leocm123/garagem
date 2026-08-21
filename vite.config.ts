import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import { fileURLToPath } from 'node:url'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    /**
     * PWA da 13.7.
     *
     * `autoUpdate`: o service worker novo assume assim que baixa, sem esperar
     * todas as abas fecharem. Num app de quatro pessoas que fica meses aberto no
     * celular, o modo de espera deixaria versão velha rodando indefinidamente.
     *
     * **Precache do app shell, e nenhum cache de requisição ao Supabase.**
     * Os dados vêm do Dexie (13.3), então cachear resposta da API seria manter
     * uma segunda cópia dos mesmos dados, com regra de invalidação própria e
     * chance de discordar da primeira. O que precisa estar em cache é o código.
     *
     * O chunk do client do Supabase entra no precache junto: ele é necessário em
     * toda abertura para sincronizar, e deixá-lo fora significaria buscá-lo na
     * rede ruim do posto em vez de ler do disco.
     */
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg'],
      manifest: {
        name: 'Garagem',
        short_name: 'Garagem',
        description: 'Controle de abastecimento da casa',
        lang: 'pt-BR',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        background_color: '#171717',
        theme_color: '#171717',
        icons: [
          { src: '/icone-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icone-512.png', sizes: '512x512', type: 'image/png' },
          // `maskable` é o que impede o Android de desenhar a gota dentro de um
          // quadrado branco com borda.
          {
            src: '/icone-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,woff2,png,svg}'],
        /**
         * O gerador de PDF fica fora do precache.
         *
         * São 1,26 MB, mais da metade de tudo que o service worker baixaria na
         * instalação, para servir um botão que a maioria dos meses ninguém toca.
         * Precache de app shell (13.7) é o que a tela precisa para abrir; o
         * relatório mensal é outra coisa, e engordar a primeira instalação em
         * 50% por causa dele contraria o motivo de existir precache.
         *
         * A regra de runtime abaixo cacheia o chunk no primeiro uso, então só a
         * primeira geração de PDF depende de rede. O nome do arquivo carrega
         * hash de conteúdo, o que torna `CacheFirst` seguro: build novo é URL
         * nova. Isso não conflita com o "sem cache de requisição ao Supabase" da
         * 13.7 — é código do próprio app, não dado.
         */
        globIgnores: ['**/react-pdf*.js'],
        runtimeCaching: [
          {
            urlPattern: /\/assets\/react-pdf.*\.js$/,
            handler: 'CacheFirst',
            options: {
              cacheName: 'garagem-pdf',
              expiration: { maxEntries: 2 },
            },
          },
        ],
        // O app é uma SPA: qualquer rota cai no index, inclusive o retorno do
        // OAuth. Nenhuma regra de runtime aponta para o Supabase, o que a 13.7
        // exige: os dados vêm do Dexie, e cachear resposta da API seria manter
        // uma segunda cópia com invalidação própria.
        navigateFallback: '/index.html',
        // O chunk do Recharts passa de 300 kB e é precache legítimo: sem elevar
        // o teto, o Workbox o deixaria de fora e o gráfico quebraria offline.
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
      },
      devOptions: {
        // Service worker desligado em `npm run dev`: com ele ligado, cada
        // recarga serve o bundle do cache e a edição parece não ter efeito.
        enabled: false,
      },
    }),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
})
