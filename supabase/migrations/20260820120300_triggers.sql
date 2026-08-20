-- Triggers obrigatórios da 13.5.
--
-- Aqui vive tudo que é regra de negócio e que policy não sabe expressar:
-- policy autoriza linha, não sabe dizer "esta coluna não mudou" nem comparar
-- linha nova com linha antiga.

-- atualizado_em ----------------------------------------------------------
-- O pull incremental e a resolução de conflito last-write-wins dependem
-- inteiramente deste campo (13.6), e o timestamp é sempre do servidor. Se o
-- cliente mandasse o dele, um relógio adiantado no celular de alguém
-- venceria toda edição alheia para sempre.
create or replace function public.set_atualizado_em()
returns trigger language plpgsql as $$
begin
  new.atualizado_em := now();
  return new;
end $$;

create trigger casa_atualizado_em_trg before update on public.casa
  for each row execute function public.set_atualizado_em();

create trigger usuario_atualizado_em_trg before update on public.usuario
  for each row execute function public.set_atualizado_em();

create trigger veiculo_atualizado_em_trg before update on public.veiculo
  for each row execute function public.set_atualizado_em();

create trigger posto_atualizado_em_trg before update on public.posto
  for each row execute function public.set_atualizado_em();

create trigger abastecimento_atualizado_em_trg before update on public.abastecimento
  for each row execute function public.set_atualizado_em();

-- Colunas imutáveis de abastecimento -------------------------------------
create or replace function public.abastecimento_protege_imutaveis()
returns trigger language plpgsql as $$
begin
  if new.id <> old.id then
    raise exception 'abastecimento.id é imutável: o upsert por id é o que torna o sync idempotente (13.6)';
  end if;

  if new.casa_id <> old.casa_id then
    raise exception 'abastecimento.casa_id é imutável';
  end if;

  if new.registrado_por_id <> old.registrado_por_id then
    raise exception 'abastecimento.registrado_por_id é imutável após a criação (4.5)';
  end if;

  if new.criado_em <> old.criado_em then
    raise exception 'abastecimento.criado_em é imutável';
  end if;

  return new;
end $$;

create trigger abastecimento_imutaveis_trg before update on public.abastecimento
  for each row execute function public.abastecimento_protege_imutaveis();

-- Coerência de abastecimento ---------------------------------------------
-- Roda como invoker, e isso é intencional: linha de outra casa é invisível
-- pela RLS, então uma FK apontando para fora da casa cai no "não encontrado"
-- em vez de vazar a existência do registro.
create or replace function public.abastecimento_valida()
returns trigger language plpgsql as $$
declare
  v_veiculo public.veiculo;
begin
  -- 5.6: data futura é bloqueada, com fuso fixo em America/Sao_Paulo. Vive em
  -- trigger porque check constraint exige função immutable e now() é stable.
  if new.data > (now() at time zone 'America/Sao_Paulo')::date then
    raise exception 'Data futura não é permitida (5.6): %', new.data;
  end if;

  select v.* into v_veiculo from public.veiculo v where v.id = new.veiculo_id;

  if not found then
    raise exception 'Veículo inexistente ou de outra casa';
  end if;

  if v_veiculo.casa_id <> new.casa_id then
    raise exception 'Veículo pertence a outra casa';
  end if;

  -- 4.5: o veículo precisa estar ativo no momento do registro. Só na
  -- criação: editar ou excluir abastecimento antigo de veículo arquivado
  -- continua permitido, senão o histórico congelaria junto (5.8).
  if tg_op = 'INSERT' and v_veiculo.arquivado_em is not null then
    raise exception 'Veículo arquivado não aceita novo abastecimento (5.8)';
  end if;

  -- 5.2: o combustível gravado precisa pertencer a combustiveis_aceitos.
  -- Verificado só quando o valor entra ou muda: se um admin remover um
  -- combustível do veículo depois, o histórico antigo continua editável e
  -- excluível.
  if new.combustivel is not null
     and (tg_op = 'INSERT' or new.combustivel is distinct from old.combustivel)
     and not (new.combustivel = any (v_veiculo.combustiveis_aceitos)) then
    raise exception 'Combustível % não é aceito por este veículo (5.2)', new.combustivel;
  end if;

  if new.posto_id is not null
     and not exists (select 1 from public.posto p
                      where p.id = new.posto_id and p.casa_id = new.casa_id) then
    raise exception 'Posto inexistente ou de outra casa';
  end if;

  if not exists (select 1 from public.usuario u
                  where u.id = new.pagante_id and u.casa_id = new.casa_id) then
    raise exception 'Pagante não é da casa';
  end if;

  if not exists (select 1 from public.usuario u
                  where u.id = new.registrado_por_id and u.casa_id = new.casa_id) then
    raise exception 'Quem registrou não é da casa';
  end if;

  return new;
end $$;

create trigger abastecimento_valida_trg
  before insert or update on public.abastecimento
  for each row execute function public.abastecimento_valida();

-- Colunas privilegiadas de usuario ---------------------------------------
-- Policy não restringe coluna, então a separação entre "o dono edita nome e
-- foto" e "só admin muda papel e remove membro" (13.5) vive aqui.
create or replace function public.usuario_protege_privilegios()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.id <> old.id then
    raise exception 'usuario.id é imutável: é o mesmo id de auth.users (13.4)';
  end if;

  if new.casa_id <> old.casa_id then
    raise exception 'usuario.casa_id é imutável: um usuário pertence a exatamente uma casa (4.2)';
  end if;

  if new.email <> old.email then
    raise exception 'usuario.email vem do Google e não é editável (4.2)';
  end if;

  if new.criado_em <> old.criado_em then
    raise exception 'usuario.criado_em é imutável';
  end if;

  if (new.papel <> old.papel or new.removido_em is distinct from old.removido_em)
     and not public.eh_admin() then
    raise exception 'Somente admin altera papel ou remove membro (3.1)';
  end if;

  -- 3.3: uma casa sempre precisa de no mínimo um admin, e o único admin não
  -- pode se rebaixar nem sair.
  if old.papel = 'admin'
     and (new.papel <> 'admin' or new.removido_em is not null)
     and not exists (select 1 from usuario
                      where casa_id = old.casa_id
                        and id <> old.id
                        and papel = 'admin'
                        and removido_em is null) then
    raise exception 'A casa precisa de pelo menos um admin (3.3)';
  end if;

  return new;
end $$;

create trigger usuario_privilegios_trg before update on public.usuario
  for each row execute function public.usuario_protege_privilegios();
