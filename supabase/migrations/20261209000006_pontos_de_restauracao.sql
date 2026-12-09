-- =====================================================================
-- Julius: pontos de restauração (criar e restaurar no servidor)
--
-- Restaurar apaga os dados financeiros atuais e recria os do ponto
-- escolhido. Isso roda dentro de UMA função, numa única transação:
-- ou tudo dá certo, ou nada muda. Antes de restaurar, um ponto
-- automático ("Antes de restaurar") é criado, para permitir voltar atrás.
--
-- As funções são security invoker: rodam com as permissões de quem
-- chama, então as políticas RLS continuam valendo (ninguém lê, cria
-- ou restaura dados de outra pessoa).
-- =====================================================================

-- Origem de cada ponto, para a tela e para a limpeza dos automáticos
alter table public.snapshots
  add column origin text not null default 'manual'
    check (origin in ('manual', 'auto', 'pre_restore', 'import'));

create index snapshots_user_origin_idx on public.snapshots (user_id, origin, created_at desc);

-- Guarda só os 8 pontos automáticos (semanais e "antes de restaurar") mais
-- recentes de quem chama. Os manuais e importados nunca são apagados sozinhos.
-- Sempre filtra por auth.uid(): não há como apagar pontos de outra pessoa.
create or replace function private.prune_snapshots()
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.snapshots s
  where s.user_id = (select auth.uid())
    and s.origin in ('auto', 'pre_restore')
    and s.id not in (
      select k.id from public.snapshots k
      where k.user_id = (select auth.uid()) and k.origin in ('auto', 'pre_restore')
      order by k.created_at desc
      limit 8
    );
$$;

revoke execute on function private.prune_snapshots() from public, anon;
grant execute on function private.prune_snapshots() to authenticated;

-- ---------------------------------------------------------------------
-- Criar ponto de restauração com todos os dados financeiros do usuário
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
      'goals', coalesce((select jsonb_agg(to_jsonb(g) order by g.created_at) from public.goals g where g.user_id = v_uid), '[]')
    )
  )
  returning id into v_id;

  if p_origin <> 'manual' then
    perform private.prune_snapshots();
  end if;

  return v_id;
end;
$$;

-- ---------------------------------------------------------------------
-- Restaurar: troca todos os dados financeiros pelos do ponto escolhido
-- ---------------------------------------------------------------------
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

  -- O RLS garante que só o dono encontra o ponto
  select s.data, s.label into v_data, v_label
  from public.snapshots s
  where s.id = p_id and s.user_id = v_uid;

  if v_data is null then
    raise exception 'ponto de restauração não encontrado' using errcode = 'P0002';
  end if;
  if coalesce((v_data ->> 'version')::int, 0) <> 1 then
    raise exception 'formato de ponto de restauração não suportado' using errcode = '22023';
  end if;

  -- Cópia de segurança do estado atual, para poder desfazer
  v_backup := public.create_snapshot('Antes de restaurar "' || left(v_label, 50) || '"', 'pre_restore');

  -- Apaga na ordem das dependências
  delete from public.goals where user_id = v_uid;
  delete from public.transactions where user_id = v_uid;
  delete from public.credit_cards where user_id = v_uid;
  delete from public.categories where user_id = v_uid;
  delete from public.accounts where user_id = v_uid;

  -- Recria; user_id é sempre o de quem restaura (vale também para importados)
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

  return v_backup;
end;
$$;

revoke execute on function public.create_snapshot(text, text) from public, anon;
revoke execute on function public.restore_snapshot(uuid) from public, anon;
grant execute on function public.create_snapshot(text, text) to authenticated;
grant execute on function public.restore_snapshot(uuid) to authenticated;
