-- Row Level Security (13.5).
--
-- Este arquivo é a fronteira de segurança do projeto inteiro. Não existe
-- backend: qualquer validação que more só no JavaScript é contornável pelo
-- devtools (13.1). O que vale é o que está aqui.
--
-- Três regras estruturam tudo:
--
-- 1. Leitura sempre liberada para a casa inteira. Todos os membros veem tudo
--    (decisão da seção 2), então a policy de select é uniforme.
-- 2. Toda policy de update tem `with check` espelhando o `using`. O `using`
--    diz quais linhas posso tocar, o `with check` diz em que estado posso
--    deixá-las. Sem o segundo, um membro autorizado a editar poderia trocar o
--    casa_id e empurrar a linha para outra casa.
-- 3. Nenhuma policy de delete em nenhuma tabela. Exclusão é sempre soft
--    delete, obrigatório para o offline funcionar (5.7). Sem policy, o DELETE
--    físico fica bloqueado por padrão, que é exatamente o desejado.

alter table public.casa enable row level security;
alter table public.usuario enable row level security;
alter table public.veiculo enable row level security;
alter table public.posto enable row level security;
alter table public.abastecimento enable row level security;
alter table public.convite enable row level security;

-- casa -------------------------------------------------------------------
-- Sem insert: casa nasce só pela função criar_casa (13.4).
create policy casa_ler on public.casa for select
  using (id = casa_do_usuario());

create policy casa_alterar on public.casa for update
  using (id = casa_do_usuario() and eh_admin())
  with check (id = casa_do_usuario() and eh_admin());

-- usuario ----------------------------------------------------------------
-- Sem insert: usuario nasce só por criar_casa ou aceitar_convite (13.4).
-- Uma única policy de update cobre dono e admin, porque policy não restringe
-- coluna. Quem separa "nome e foto" de "papel e remoção" é o trigger
-- usuario_privilegios_trg.
create policy usuario_ler on public.usuario for select
  using (casa_id = casa_do_usuario());

create policy usuario_alterar on public.usuario for update
  using (casa_id = casa_do_usuario() and (id = auth.uid() or eh_admin()))
  with check (casa_id = casa_do_usuario() and (id = auth.uid() or eh_admin()));

-- veiculo ----------------------------------------------------------------
-- Criar e editar veículo é privilégio de admin (3.1) e exige conexão (7.4).
create policy veiculo_ler on public.veiculo for select
  using (casa_id = casa_do_usuario());

create policy veiculo_criar on public.veiculo for insert
  with check (casa_id = casa_do_usuario() and eh_admin());

create policy veiculo_alterar on public.veiculo for update
  using (casa_id = casa_do_usuario() and eh_admin())
  with check (casa_id = casa_do_usuario() and eh_admin());

-- posto ------------------------------------------------------------------
-- A exceção do projeto: insert liberado a qualquer membro da casa, porque a
-- 3.2 e a 5.9 dão ao membro o direito de criar posto durante o registro, pela
-- opção "Outro". O que ele não pode é editar nem arquivar posto existente.
create policy posto_ler on public.posto for select
  using (casa_id = casa_do_usuario());

create policy posto_criar on public.posto for insert
  with check (casa_id = casa_do_usuario());

create policy posto_alterar on public.posto for update
  using (casa_id = casa_do_usuario() and eh_admin())
  with check (casa_id = casa_do_usuario() and eh_admin());

-- abastecimento ----------------------------------------------------------
-- Materializa a regra 5.7: edita e exclui quem registrou, ou qualquer admin.
create policy abastecimento_ler on public.abastecimento for select
  using (casa_id = casa_do_usuario());

create policy abastecimento_criar on public.abastecimento for insert
  with check (casa_id = casa_do_usuario()
              and registrado_por_id = auth.uid());

create policy abastecimento_alterar on public.abastecimento for update
  using (casa_id = casa_do_usuario()
         and (registrado_por_id = auth.uid() or eh_admin()))
  with check (casa_id = casa_do_usuario()
              and (registrado_por_id = auth.uid() or eh_admin()));

-- convite ----------------------------------------------------------------
-- Só admin gera e lê convite (5.10). O convidado nunca toca nesta tabela:
-- quem resolve o token é aceitar_convite. Sem policy de update, porque marcar
-- como usado também é trabalho da função.
create policy convite_ler on public.convite for select
  using (casa_id = casa_do_usuario() and eh_admin());

create policy convite_criar on public.convite for insert
  with check (casa_id = casa_do_usuario()
              and eh_admin()
              and criado_por_id = auth.uid());

-- Privilégios de tabela --------------------------------------------------
-- RLS filtra linha, grant permite a operação. Os dois são necessários, e o
-- grant é o que garante que ninguém alcance uma operação que nem deveria
-- tentar: sem grant de delete, o DELETE físico morre antes da RLS.
--
-- `anon` não precisa de nada. O login acontece pela API de auth, e todo dado
-- do app exige sessão.
revoke all on public.casa from anon;
revoke all on public.usuario from anon;
revoke all on public.veiculo from anon;
revoke all on public.posto from anon;
revoke all on public.abastecimento from anon;
revoke all on public.convite from anon;

revoke all on public.casa from authenticated;
revoke all on public.usuario from authenticated;
revoke all on public.veiculo from authenticated;
revoke all on public.posto from authenticated;
revoke all on public.abastecimento from authenticated;
revoke all on public.convite from authenticated;

grant select, update on public.casa to authenticated;
grant select, update on public.usuario to authenticated;
grant select, insert, update on public.veiculo to authenticated;
grant select, insert, update on public.posto to authenticated;
grant select, insert, update on public.abastecimento to authenticated;
grant select, insert on public.convite to authenticated;

-- Privilégios de função --------------------------------------------------
-- Por padrão o Postgres dá execute a public em toda função nova. Revogar e
-- conceder de novo deixa explícito quem chama o quê.
revoke all on function public.casa_do_usuario() from public;
revoke all on function public.eh_admin() from public;
revoke all on function public.criar_casa(text) from public;
revoke all on function public.aceitar_convite(text) from public;
-- combustiveis_validos fica com o execute padrão de propósito: ela é avaliada
-- dentro de um check constraint, e revogar o privilégio faria o insert falhar
-- por permissão em vez de por regra.

-- As auxiliares são avaliadas dentro das policies, como o usuário da
-- requisição, portanto ele precisa de execute.
grant execute on function public.casa_do_usuario() to authenticated;
grant execute on function public.eh_admin() to authenticated;
grant execute on function public.criar_casa(text) to authenticated;
grant execute on function public.aceitar_convite(text) to authenticated;
