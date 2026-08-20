-- Funções auxiliares da RLS (13.5) e as duas portas de entrada de usuário na
-- casa (13.4).

-- Auxiliares da RLS ------------------------------------------------------
-- Ambas são security definer para não recursar na RLS da própria tabela
-- usuario, e ambas filtram removido_em: quem saiu da casa não é membro nem
-- admin de nada.
create or replace function public.casa_do_usuario()
returns uuid language sql stable security definer set search_path = public as $$
  select casa_id from usuario
  where id = auth.uid() and removido_em is null
$$;

create or replace function public.eh_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(
    (select papel = 'admin' from usuario
     where id = auth.uid() and removido_em is null),
    false)
$$;

-- Portas de entrada ------------------------------------------------------
-- Não existe policy de insert em usuario. Um insert liberado permitiria que
-- qualquer autenticado que descobrisse um casa_id se inserisse numa casa
-- alheia, e a RLS não tem como distinguir "estou entrando na casa certa" de
-- "estou invadindo". Entrar numa casa é operação com regra de negócio.
--
-- As duas funções abaixo rodam com privilégio elevado, portanto validam tudo
-- internamente e derivam a identidade sempre de auth.uid(), nunca de
-- parâmetro. Nenhuma delas recebe casa_id nem usuario_id.

create or replace function public.criar_casa(p_nome text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_casa_id uuid;
  v_email text;
  v_nome text;
  v_foto text;
begin
  if v_uid is null then
    raise exception 'Não autenticado';
  end if;

  -- Um usuário pertence a exatamente uma casa na v1 (4.2), então quem já tem
  -- casa não cria outra.
  if exists (select 1 from usuario where id = v_uid) then
    raise exception 'Usuário já pertence a uma casa';
  end if;

  if p_nome is null or char_length(trim(p_nome)) = 0 then
    raise exception 'Nome da casa é obrigatório';
  end if;

  if char_length(trim(p_nome)) > 60 then
    raise exception 'Nome da casa passa de 60 caracteres';
  end if;

  select u.email,
         coalesce(
           u.raw_user_meta_data ->> 'full_name',
           u.raw_user_meta_data ->> 'name',
           split_part(u.email, '@', 1)),
         u.raw_user_meta_data ->> 'avatar_url'
    into v_email, v_nome, v_foto
    from auth.users u
   where u.id = v_uid;

  if not found then
    raise exception 'Usuário autenticado não encontrado';
  end if;

  -- Casa e admin na mesma transação: garante a regra 3.3 de que a primeira
  -- pessoa é admin e de que nunca existe casa sem admin.
  insert into casa (nome) values (trim(p_nome)) returning id into v_casa_id;

  insert into usuario (id, casa_id, email, nome, foto_url, papel)
  values (v_uid, v_casa_id, v_email, left(v_nome, 60), v_foto, 'admin');

  return v_casa_id;
end $$;

create or replace function public.aceitar_convite(p_token text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_convite convite;
  v_email text;
  v_nome text;
  v_foto text;
begin
  if v_uid is null then
    raise exception 'Não autenticado';
  end if;

  if exists (select 1 from usuario where id = v_uid) then
    raise exception 'Usuário já pertence a uma casa';
  end if;

  if p_token is null or char_length(trim(p_token)) = 0 then
    raise exception 'Convite inválido';
  end if;

  -- `for update` serializa dois aceites simultâneos do mesmo link: o segundo
  -- espera, encontra usado_em preenchido e é recusado.
  select c.* into v_convite
    from convite c
   where c.token = trim(p_token)
     for update;

  if not found then
    raise exception 'Convite inválido';
  end if;

  if v_convite.usado_em is not null then
    raise exception 'Convite já utilizado';
  end if;

  if v_convite.expira_em <= now() then
    raise exception 'Convite expirado';
  end if;

  select u.email,
         coalesce(
           u.raw_user_meta_data ->> 'full_name',
           u.raw_user_meta_data ->> 'name',
           split_part(u.email, '@', 1)),
         u.raw_user_meta_data ->> 'avatar_url'
    into v_email, v_nome, v_foto
    from auth.users u
   where u.id = v_uid;

  if not found then
    raise exception 'Usuário autenticado não encontrado';
  end if;

  -- casa_id vem do convite, nunca de parâmetro.
  insert into usuario (id, casa_id, email, nome, foto_url, papel)
  values (v_uid, v_convite.casa_id, v_email, left(v_nome, 60), v_foto, 'membro');

  update convite
     set usado_em = now(),
         usado_por_id = v_uid
   where id = v_convite.id;

  return v_convite.casa_id;
end $$;
