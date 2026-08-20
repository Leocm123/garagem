-- Tabelas da seção 4. Todo timestamp em UTC (`timestamptz`), apresentado em
-- America/Sao_Paulo pela interface.
--
-- `on delete restrict` em toda FK: nada neste modelo é excluído fisicamente.
-- Exclusão é sempre soft delete, e a FK existe justamente para impedir que um
-- delete físico acidental leve histórico embora.

-- 4.1 -------------------------------------------------------------------
create table public.casa (
  id uuid not null default gen_random_uuid(),
  nome text not null,
  criada_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),

  constraint casa_pk primary key (id),
  constraint casa_nome_ck check (char_length(nome) between 1 and 60)
);

-- 4.2 -------------------------------------------------------------------
-- `usuario.id` é igual ao `auth.users.id` (13.4), o que permite comparar
-- direto com auth.uid() nas policies. A linha nasce exclusivamente pelas
-- funções criar_casa e aceitar_convite: não existe policy de insert.
create table public.usuario (
  id uuid not null,
  casa_id uuid not null,
  email text not null,
  nome text not null,
  foto_url text,
  papel public.papel_usuario not null default 'membro',
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  removido_em timestamptz,

  constraint usuario_pk primary key (id),
  constraint usuario_auth_fk foreign key (id) references auth.users (id)
    on delete restrict,
  constraint usuario_casa_fk foreign key (casa_id) references public.casa (id)
    on delete restrict,
  constraint usuario_email_ck check (char_length(email) between 3 and 320),
  constraint usuario_nome_ck check (char_length(nome) between 1 and 60)
);

create index usuario_casa_idx on public.usuario (casa_id)
  where removido_em is null;

-- 4.3 -------------------------------------------------------------------
-- Não existe constraint de unicidade de `cor`: a regra da 4.3 tem exceção
-- quando as oito cores estão em uso, e uma constraint bloquearia o nono
-- veículo. A verificação e o aviso vivem no cliente.
create table public.veiculo (
  id uuid not null default gen_random_uuid(),
  casa_id uuid not null,
  apelido text not null,
  tipo public.tipo_veiculo not null,
  cor public.cor_veiculo not null,
  combustiveis_aceitos public.combustivel[] not null,
  combustivel_padrao public.combustivel not null,
  marca text,
  modelo text,
  ano integer,
  placa text,
  meta_mensal numeric(10, 2),
  arquivado_em timestamptz,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),

  constraint veiculo_pk primary key (id),
  constraint veiculo_casa_fk foreign key (casa_id) references public.casa (id)
    on delete restrict,
  constraint veiculo_apelido_casa_uk unique (casa_id, apelido),
  constraint veiculo_apelido_ck check (char_length(apelido) between 1 and 30),
  constraint veiculo_combustiveis_ck
    check (public.combustiveis_validos(combustiveis_aceitos)),
  constraint veiculo_padrao_aceito_ck
    check (combustivel_padrao = any (combustiveis_aceitos)),
  constraint veiculo_marca_ck check (marca is null or char_length(marca) <= 40),
  constraint veiculo_modelo_ck check (modelo is null or char_length(modelo) <= 40),
  constraint veiculo_placa_ck check (placa is null or char_length(placa) <= 8),
  -- A 4.3 pede "entre 1950 e ano atual + 1", mas check constraint exige
  -- função immutable e now() é stable. O limite exato fica no schema Zod do
  -- formulário; aqui vai a faixa grosseira que impede lixo no banco.
  constraint veiculo_ano_ck check (ano is null or ano between 1950 and 2100),
  constraint veiculo_meta_mensal_ck
    check (meta_mensal is null or meta_mensal >= 0)
);

create index veiculo_casa_idx on public.veiculo (casa_id)
  where arquivado_em is null;

-- 4.4 -------------------------------------------------------------------
-- Sem constraint de unicidade de apelido, por decisão registrada na 4.4:
-- garantir "sem acento e case-insensitive" no banco exigiria extensão
-- unaccent, função wrapper immutable e coluna gerada. A prevenção de
-- duplicata é o aviso de nome parecido no cliente.
create table public.posto (
  id uuid not null default gen_random_uuid(),
  casa_id uuid not null,
  apelido text not null,
  bandeira public.bandeira_posto,
  favorito boolean not null default false,
  arquivado_em timestamptz,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),

  constraint posto_pk primary key (id),
  constraint posto_casa_fk foreign key (casa_id) references public.casa (id)
    on delete restrict,
  constraint posto_apelido_ck check (char_length(apelido) between 1 and 50)
);

create index posto_casa_idx on public.posto (casa_id)
  where arquivado_em is null;

-- 4.5 -------------------------------------------------------------------
-- Entidade central, e a única que funciona offline (7.4).
--
-- `id` sem default de propósito: o UUID é gerado no cliente (7.1) e o
-- servidor nunca gera id de abastecimento. Um default aqui esconderia um bug
-- de cliente que esquecesse de mandar o id, e o upsert por id deixaria de ser
-- idempotente.
--
-- Os numéricos ficam decimais no Postgres e inteiros na menor unidade no
-- JavaScript. A tabela de conversão está na 4.5 e a fronteira é o mapper do
-- sync (13.6).
create table public.abastecimento (
  id uuid not null,
  casa_id uuid not null,
  veiculo_id uuid not null,
  data date not null,
  valor_total numeric(10, 2) not null,
  litros numeric(8, 3),
  preco_litro numeric(6, 3),
  odometro integer,
  tanque_cheio boolean not null default false,
  posto_id uuid,
  combustivel public.combustivel,
  registrado_por_id uuid not null,
  pagante_id uuid not null,
  observacao text,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  deletado_em timestamptz,

  constraint abastecimento_pk primary key (id),
  constraint abastecimento_casa_fk foreign key (casa_id)
    references public.casa (id) on delete restrict,
  constraint abastecimento_veiculo_fk foreign key (veiculo_id)
    references public.veiculo (id) on delete restrict,
  constraint abastecimento_posto_fk foreign key (posto_id)
    references public.posto (id) on delete restrict,
  constraint abastecimento_registrado_por_fk foreign key (registrado_por_id)
    references public.usuario (id) on delete restrict,
  constraint abastecimento_pagante_fk foreign key (pagante_id)
    references public.usuario (id) on delete restrict,
  constraint abastecimento_valor_total_ck
    check (valor_total > 0 and valor_total <= 99999.99),
  constraint abastecimento_litros_ck check (litros is null or litros > 0),
  constraint abastecimento_preco_litro_ck
    check (preco_litro is null or preco_litro > 0),
  constraint abastecimento_odometro_ck
    check (odometro is null or odometro between 0 and 9999999),
  constraint abastecimento_observacao_ck
    check (observacao is null or char_length(observacao) <= 280)
);

-- Índices da 4.5. O filtro `deletado_em is null` acompanha a regra 5.7: o
-- registro excluído desaparece de toda a interface, inclusive dos totais.
create index abastecimento_casa_data_idx
  on public.abastecimento (casa_id, data desc)
  where deletado_em is null;

create index abastecimento_veiculo_data_idx
  on public.abastecimento (veiculo_id, data desc)
  where deletado_em is null;

create index abastecimento_veiculo_odometro_idx
  on public.abastecimento (veiculo_id, odometro)
  where deletado_em is null;

-- 4.6 -------------------------------------------------------------------
-- O convidado nunca lê esta tabela: quem resolve o token é aceitar_convite,
-- que roda como security definer.
create table public.convite (
  id uuid not null default gen_random_uuid(),
  casa_id uuid not null,
  token text not null default replace(gen_random_uuid()::text, '-', ''),
  expira_em timestamptz not null default now() + interval '7 days',
  usado_em timestamptz,
  usado_por_id uuid,
  criado_por_id uuid not null,
  criado_em timestamptz not null default now(),

  constraint convite_pk primary key (id),
  constraint convite_casa_fk foreign key (casa_id) references public.casa (id)
    on delete restrict,
  constraint convite_usado_por_fk foreign key (usado_por_id)
    references public.usuario (id) on delete restrict,
  constraint convite_criado_por_fk foreign key (criado_por_id)
    references public.usuario (id) on delete restrict,
  constraint convite_token_uk unique (token),
  constraint convite_token_ck check (char_length(token) >= 32),
  -- Convite usado tem sempre quem usou, e vice-versa.
  constraint convite_uso_coerente_ck
    check ((usado_em is null) = (usado_por_id is null))
);

create index convite_casa_idx on public.convite (casa_id)
  where usado_em is null;

-- Índices do pull incremental (13.6) ------------------------------------
-- O pull é `where atualizado_em > ultimo_sync` por tabela espelhada. Sem
-- estes índices, cada sincronização faz varredura completa. `convite` fica
-- fora porque não é espelhado no Dexie.
create index casa_atualizado_em_idx
  on public.casa (atualizado_em);

create index usuario_casa_atualizado_em_idx
  on public.usuario (casa_id, atualizado_em);

create index veiculo_casa_atualizado_em_idx
  on public.veiculo (casa_id, atualizado_em);

create index posto_casa_atualizado_em_idx
  on public.posto (casa_id, atualizado_em);

create index abastecimento_casa_atualizado_em_idx
  on public.abastecimento (casa_id, atualizado_em);
