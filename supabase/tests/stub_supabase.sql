-- Stub do que o Supabase fornece e o Postgres cru não tem.
--
-- Tudo neste arquivo é falso de propósito, e é exatamente aqui que mora a
-- limitação do harness: passar nos testes não substitui verificar no projeto
-- real. Ver a ressalva na seção 13.10.

create schema auth;

-- No Supabase, esta tabela é gerenciada pelo GoTrue e tem dezenas de colunas.
-- Aqui existe só o que criar_casa e aceitar_convite leem.
create table auth.users (
  id uuid primary key,
  email text not null,
  raw_user_meta_data jsonb not null default '{}'::jsonb
);

-- No Supabase, auth.uid() extrai o `sub` do JWT verificado. Aqui lê um GUC
-- que o harness escreve na mão, do mesmo jeito que o PostgREST faria.
create or replace function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;

-- Os dois roles que o Supabase já traz criados.
create role anon;
create role authenticated;

grant usage on schema public to anon, authenticated;
grant usage on schema auth to authenticated;
