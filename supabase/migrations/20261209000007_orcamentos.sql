-- =====================================================================
-- Julius: orçamentos por categoria, definidos mês a mês
--
-- Um orçamento é o limite de gasto de uma categoria principal de despesa
-- num mês (month = dia 1). As despesas das subcategorias contam na
-- categoria principal. Cada mês tem os seus valores; a tela oferece
-- copiar os orçamentos do mês anterior.
-- =====================================================================

create table public.budgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  category_id uuid not null,
  month date not null check (extract(day from month) = 1),
  amount_cents bigint not null check (amount_cents > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, category_id, month),
  -- Apagar a categoria apaga os orçamentos dela
  foreign key (category_id, user_id) references public.categories (id, user_id) on delete cascade
);

create index budgets_user_month_idx on public.budgets (user_id, month);
create index budgets_category_idx on public.budgets (category_id, user_id);
create trigger budgets_updated_at before update on public.budgets
  for each row execute function public.set_updated_at();

-- Segurança: mesmas regras das outras tabelas financeiras
alter table public.budgets enable row level security;

create policy "budgets: dono e compartilhados leem" on public.budgets
  for select to authenticated
  using (user_id = (select auth.uid()) or user_id in (select private.shared_owner_ids()));
create policy "budgets: dono cria" on public.budgets
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "budgets: dono altera" on public.budgets
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "budgets: dono apaga" on public.budgets
  for delete to authenticated using (user_id = (select auth.uid()));

grant select, insert, update, delete on public.budgets to authenticated;
revoke all on public.budgets from anon;

-- ---------------------------------------------------------------------
-- Pontos de restauração passam a incluir os orçamentos.
-- Pontos antigos (sem "budgets") continuam restaurando normalmente.
-- ---------------------------------------------------------------------
create or replace function public.create_snapshot(p_label text, p_origin text default 'manual')
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'não autenticado' using errcode = '42501';
  end if;
  if p_origin not in ('manual', 'auto', 'pre_restore') then
    raise exception 'origem inválida' using errcode = '22023';
  end if;

  insert into public.snapshots (user_id, label, origin, data)
  values (
    v_uid,
    left(coalesce(nullif(trim(p_label), ''), 'Ponto de restauração'), 80),
    p_origin,
    jsonb_build_object(
      'version', 1,
      'created_at', now(),
      'accounts', coalesce((select jsonb_agg(to_jsonb(a) order by a.created_at) from public.accounts a where a.user_id = v_uid), '[]'),
      'categories', coalesce((select jsonb_agg(to_jsonb(c) order by c.created_at) from public.categories c where c.user_id = v_uid), '[]'),
      'credit_cards', coalesce((select jsonb_agg(to_jsonb(k) order by k.created_at) from public.credit_cards k where k.user_id = v_uid), '[]'),
      'transactions', coalesce((select jsonb_agg(to_jsonb(t) order by t.date, t.created_at) from public.transactions t where t.user_id = v_uid), '[]'),
      'goals', coalesce((select jsonb_agg(to_jsonb(g) order by g.created_at) from public.goals g where g.user_id = v_uid), '[]'),
      'budgets', coalesce((select jsonb_agg(to_jsonb(b) order by b.month, b.created_at) from public.budgets b where b.user_id = v_uid), '[]')
    )
  )
  returning id into v_id;

  if p_origin <> 'manual' then
    perform private.prune_snapshots();
  end if;

  return v_id;
end;
$$;

create or replace function public.restore_snapshot(p_id uuid)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_data jsonb;
  v_label text;
  v_backup uuid;
begin
  if v_uid is null then
    raise exception 'não autenticado' using errcode = '42501';
  end if;

  select s.data, s.label into v_data, v_label
  from public.snapshots s
  where s.id = p_id and s.user_id = v_uid;

  if v_data is null then
    raise exception 'ponto de restauração não encontrado' using errcode = 'P0002';
  end if;
  if coalesce((v_data ->> 'version')::int, 0) <> 1 then
    raise exception 'formato de ponto de restauração não suportado' using errcode = '22023';
  end if;

  v_backup := public.create_snapshot('Antes de restaurar "' || left(v_label, 50) || '"', 'pre_restore');

  delete from public.budgets where user_id = v_uid;
  delete from public.goals where user_id = v_uid;
  delete from public.transactions where user_id = v_uid;
  delete from public.credit_cards where user_id = v_uid;
  delete from public.categories where user_id = v_uid;
  delete from public.accounts where user_id = v_uid;

  insert into public.accounts
  select (jsonb_populate_record(null::public.accounts, e || jsonb_build_object('user_id', v_uid))).*
  from jsonb_array_elements(v_data -> 'accounts') e;

  insert into public.categories
  select (jsonb_populate_record(null::public.categories, e || jsonb_build_object('user_id', v_uid))).*
  from jsonb_array_elements(v_data -> 'categories') e;

  insert into public.credit_cards
  select (jsonb_populate_record(null::public.credit_cards, e || jsonb_build_object('user_id', v_uid))).*
  from jsonb_array_elements(v_data -> 'credit_cards') e;

  insert into public.transactions
  select (jsonb_populate_record(null::public.transactions, e || jsonb_build_object('user_id', v_uid))).*
  from jsonb_array_elements(v_data -> 'transactions') e;

  insert into public.goals
  select (jsonb_populate_record(null::public.goals, e || jsonb_build_object('user_id', v_uid))).*
  from jsonb_array_elements(v_data -> 'goals') e;

  insert into public.budgets
  select (jsonb_populate_record(null::public.budgets, e || jsonb_build_object('user_id', v_uid))).*
  from jsonb_array_elements(coalesce(v_data -> 'budgets', '[]'::jsonb)) e;

  return v_backup;
end;
$$;
