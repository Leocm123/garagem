# Garagem

PWA de controle de abastecimento para uso familiar. Local-first: a interface lê
do IndexedDB, o sync conversa com o Supabase.

A fonte de verdade do projeto é [`especificacao-app-abastecimento.md`](especificacao-app-abastecimento.md).
Modelo de dados, regras de negócio, arquitetura e critérios de aceite estão lá,
e nada deve ser implementado fora dela.

## Rodar localmente

```sh
npm install
cp .env.example .env.local   # preencha com os valores do seu projeto Supabase
npm run dev
```

| Comando | O que faz |
|---|---|
| `npm run dev` | servidor de desenvolvimento |
| `npm run build` | typecheck e build de produção |
| `npm run lint` | oxlint |
| `npm test` | Vitest: domínio, sync e as propriedades com fast-check |
| `npm run test:sql` | aplica as migrations num Postgres em WASM e testa policies e triggers |
| `npm run test:e2e` | Playwright no fluxo offline, contra o build de produção |

As três camadas e o que cada uma cobre estão na 13.10. O critério de aceite 4 —
registrar offline, reconectar, sincronizar sem duplicar — é o único verificado
também **à mão**, e a 13.10 tem o procedimento escrito para ser repetível.

## Configurar o Supabase

### 1. Criar o projeto

No [supabase.com](https://supabase.com), crie um projeto e guarde a região mais
próxima. O plano gratuito basta, mas ele pausa o projeto após um período sem
atividade (13.11).

### 2. Aplicar as migrations

**Na ordem do nome do arquivo. A ordem importa:** as tabelas dependem dos
enums, os triggers dependem das funções, as policies dependem de tudo.

| Ordem | Arquivo | Conteúdo |
|---|---|---|
| 1 | `20260820120000_enums.sql` | enums e o helper de `combustiveis_aceitos` |
| 2 | `20260820120100_tabelas.sql` | as 6 tabelas, constraints e índices |
| 3 | `20260820120200_funcoes.sql` | `casa_do_usuario`, `eh_admin`, `criar_casa`, `aceitar_convite` |
| 4 | `20260820120300_triggers.sql` | `atualizado_em`, imutabilidade, coerência, privilégios |
| 5 | `20260820120400_rls.sql` | RLS, policies e grants |

Pelo painel: SQL Editor, colar o conteúdo de cada arquivo e executar um por um,
conferindo que cada um terminou sem erro antes de passar ao próximo.

Pela CLI, que é o caminho recomendado se você for mexer no schema outra vez:

```sh
npx supabase link --project-ref <ref-do-projeto>
npx supabase db push
```

Antes de aplicar, vale rodar `npm run test:sql`. Ele exercita as mesmas
migrations localmente. Lembrando a ressalva da 13.10: é PGlite com auth
stubado, não é idêntico ao Supabase, e passar nele não dispensa conferir aqui.

Estas migrations **já foram aplicadas e verificadas num projeto real** em 20 de
agosto de 2026, junto com login, criação de casa, cadastro de veículo e registro
de abastecimento pelo celular. A ressalva da 13.10 continua valendo para
mudanças futuras de policy, trigger ou função, não para o que já está aqui.

### 3. Pegar as chaves

Em Project Settings, na seção de API, copie a URL do projeto e a chave `anon`
(nas versões mais novas do painel ela aparece como *publishable key*). Preencha
`.env.local`:

```
VITE_SUPABASE_URL=https://<ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<chave anon>
```

As duas são públicas por natureza e vão no bundle. A segurança vem da RLS, não
do sigilo da chave (13.4). **Nenhuma chave de service role deve entrar neste
projeto**, já que não há backend.

## Configurar o Google OAuth

O único método de login é Google (decisão da seção 2).

### 1. No Google Cloud

1. Crie um projeto em [console.cloud.google.com](https://console.cloud.google.com)
2. Configure a tela de consentimento OAuth: tipo externo, nome do app,
   e-mail de suporte. Enquanto estiver em modo de teste, adicione os e-mails da
   casa como usuários de teste
3. Em Credenciais, crie uma credencial do tipo **ID do cliente OAuth**,
   aplicativo da Web
4. Em URIs de redirecionamento autorizados, adicione exatamente:

   ```
   https://<ref-do-projeto>.supabase.co/auth/v1/callback
   ```

5. Guarde o **Client ID** e o **Client Secret**

### 2. No Supabase

1. Authentication, Providers, Google: habilite e cole o Client ID e o Client
   Secret
2. Authentication, URL Configuration:
   - **Site URL**: `http://localhost:5173` durante o desenvolvimento, depois a
     URL da Vercel
   - **Redirect URLs**: adicione as duas, `http://localhost:5173/**` e
     `https://<seu-app>.vercel.app/**`

### 3. Conferir

Faça login no app. No primeiro acesso não existe linha em `public.usuario`, e é
por isso que o app manda para o onboarding: quem cria a linha é a função
`criar_casa` ou `aceitar_convite`, nunca um insert direto (13.4).

Este caminho foi percorrido num projeto real: o nome e o e-mail vindos do
`raw_user_meta_data` do Google chegam corretos na linha de `usuario`, que era a
dúvida registrada na 13.10.

## Estrutura

```
src/
  app/            rotas e layout
  features/       abastecimento, veiculo, posto, dashboard, ajustes, exportacao
  dominio/        funções puras de cálculo, schemas Zod
  dados/          dexie.ts, supabase.ts, sync/
  ui/             componentes compartilhados, tokens
supabase/
  migrations/     schema, funções, triggers, RLS
  tests/          harness de regressão sobre PGlite
```
