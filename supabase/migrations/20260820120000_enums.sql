-- Enums do modelo de dados (seção 4) e funções auxiliares imutáveis.
--
-- Convenção de nomes deste projeto, aplicada em todas as migrations:
--   <tabela>_pk                     chave primária
--   <tabela>_<coluna>_fk            chave estrangeira
--   <tabela>_<regra>_ck             check
--   <tabela>_<colunas>_uk           unicidade
--   <tabela>_<colunas>_idx          índice
-- Nada de nome gerado pelo Postgres: alterar índice anônimo em migration
-- futura é doloroso.

create type public.papel_usuario as enum ('admin', 'membro');

create type public.tipo_veiculo as enum ('carro', 'moto');

-- As oito cores da paleta fechada da seção 8.2, na mesma ordem.
create type public.cor_veiculo as enum (
  'azul', 'verde', 'ambar', 'vermelho', 'roxo', 'ciano', 'rosa', 'ardosia'
);

create type public.combustivel as enum ('gasolina', 'etanol', 'diesel', 'gnv');

create type public.bandeira_posto as enum (
  'shell', 'ipiranga', 'petrobras', 'ale', 'branca', 'outra'
);

-- Check de `veiculo.combustiveis_aceitos`: mínimo um item e sem repetição.
-- Vive numa função porque check constraint não aceita subquery, e a
-- verificação de duplicata precisa de `distinct`. É pura, portanto immutable
-- de verdade.
create or replace function public.combustiveis_validos(lista public.combustivel[])
returns boolean language sql immutable as $$
  select lista is not null
     and cardinality(lista) >= 1
     and cardinality(lista) = (select count(distinct c) from unnest(lista) as c)
$$;
