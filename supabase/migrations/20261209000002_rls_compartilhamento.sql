-- =====================================================================
-- Julius: segurança (RLS) e compartilhamento somente leitura
--
-- Regras:
--   1. Cada usuário lê, cria, altera e apaga apenas os próprios dados.
--   2. Um usuário pode dar a outro permissão de VISUALIZAR todos os
--      seus dados financeiros. Quem visualiza nunca pode alterar nada.
--   3. Preferências e pontos de restauração nunca são compartilhados.
--   4. Visitantes sem login (role anon) não acessam nenhuma tabela.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Compartilhamentos
-- ---------------------------------------------------------------------
create table public.shares (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  viewer_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (owner_id, viewer_id),
  check (owner_id <> viewer_id)
);

create index shares_viewer_idx on public.shares (viewer_id);

-- ---------------------------------------------------------------------
-- Funções auxiliares em schema privado (não exposto pela API)
-- ---------------------------------------------------------------------
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

-- IDs de quem compartilhou os dados com o usuário logado.
-- security definer: lê shares sem passar pela RLS de shares,
-- mas filtra sempre por auth.uid().
create or replace function private.shared_owner_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select s.owner_id
  from public.shares s
  where s.viewer_id = (select auth.uid());
$$;

revoke execute on function private.shared_owner_ids() from public, anon;
grant execute on function private.shared_owner_ids() to authenticated;

-- ---------------------------------------------------------------------
-- Ativa RLS em todas as tabelas
-- ---------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.accounts enable row level security;
alter table public.categories enable row level security;
alter table public.credit_cards enable row level security;
alter table public.transactions enable row level security;
alter table public.goals enable row level security;
alter table public.user_settings enable row level security;
alter table public.snapshots enable row level security;
alter table public.shares enable row level security;

-- Nenhum acesso para quem não está logado
revoke all on all tables in schema public from anon;

-- ---------------------------------------------------------------------
-- Tabelas financeiras: dono faz tudo, quem recebeu compartilhamento só lê
-- ---------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array['accounts', 'categories', 'credit_cards', 'transactions', 'goals']
  loop
    execute format($f$
      create policy "%1$s: dono e compartilhados leem" on public.%1$I
        for select to authenticated
        using (
          user_id = (select auth.uid())
          or user_id in (select private.shared_owner_ids())
        );

      create policy "%1$s: dono cria" on public.%1$I
        for insert to authenticated
        with check (user_id = (select auth.uid()));

      create policy "%1$s: dono altera" on public.%1$I
        for update to authenticated
        using (user_id = (select auth.uid()))
        with check (user_id = (select auth.uid()));

      create policy "%1$s: dono apaga" on public.%1$I
        for delete to authenticated
        using (user_id = (select auth.uid()));
    $f$, t);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------
-- Perfis: cada um vê o próprio e o de quem tem compartilhamento com ele
-- (nos dois sentidos), para mostrar nomes na tela de compartilhamento.
-- Perfis são criados pelo gatilho de cadastro, nunca pelo app.
-- ---------------------------------------------------------------------
create policy "profiles: leitura" on public.profiles
  for select to authenticated
  using (
    id = (select auth.uid())
    or id in (select private.shared_owner_ids())
    or id in (select s.viewer_id from public.shares s where s.owner_id = (select auth.uid()))
  );

create policy "profiles: dono altera" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- ---------------------------------------------------------------------
-- Preferências e pontos de restauração: somente o dono
-- ---------------------------------------------------------------------
create policy "user_settings: dono lê" on public.user_settings
  for select to authenticated using (user_id = (select auth.uid()));
create policy "user_settings: dono altera" on public.user_settings
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "snapshots: dono lê" on public.snapshots
  for select to authenticated using (user_id = (select auth.uid()));
create policy "snapshots: dono cria" on public.snapshots
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "snapshots: dono apaga" on public.snapshots
  for delete to authenticated using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------
-- Compartilhamentos: o dono cria e revoga; quem visualiza pode ver e
-- também pode sair do compartilhamento.
-- ---------------------------------------------------------------------
create policy "shares: envolvidos leem" on public.shares
  for select to authenticated
  using (owner_id = (select auth.uid()) or viewer_id = (select auth.uid()));

create policy "shares: dono cria" on public.shares
  for insert to authenticated
  with check (owner_id = (select auth.uid()));

create policy "shares: envolvidos apagam" on public.shares
  for delete to authenticated
  using (owner_id = (select auth.uid()) or viewer_id = (select auth.uid()));

-- ---------------------------------------------------------------------
-- RPC: compartilhar meus dados com outro usuário pelo e-mail dele.
-- Retorna true se o compartilhamento existe ao final, false se o
-- e-mail não pertence a nenhum usuário.
-- ---------------------------------------------------------------------
create or replace function public.share_with_email(p_email text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner uuid := (select auth.uid());
  v_viewer uuid;
begin
  if v_owner is null then
    raise exception 'não autenticado' using errcode = '42501';
  end if;

  select u.id into v_viewer
  from auth.users u
  where lower(u.email) = lower(trim(p_email));

  if v_viewer is null then
    return false;
  end if;

  if v_viewer = v_owner then
    raise exception 'não é possível compartilhar com você mesmo' using errcode = '22023';
  end if;

  insert into public.shares (owner_id, viewer_id)
  values (v_owner, v_viewer)
  on conflict (owner_id, viewer_id) do nothing;

  return true;
end;
$$;

revoke execute on function public.share_with_email(text) from public, anon;
grant execute on function public.share_with_email(text) to authenticated;

-- Funções de gatilho não devem ser chamadas pela API
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.set_updated_at() from public, anon, authenticated;
