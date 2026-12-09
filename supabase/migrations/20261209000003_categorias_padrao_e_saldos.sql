-- =====================================================================
-- Julius: categorias padrão no cadastro e saldo das contas
-- =====================================================================

-- ---------------------------------------------------------------------
-- Categorias padrão
-- ---------------------------------------------------------------------
create or replace function private.seed_default_categories(p_user uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.categories (user_id, name, kind, color, icon, sort_order)
  select p_user, c.name, c.kind::public.category_kind, c.color, c.icon, c.ord
  from (values
    ('Alimentação',  'expense', '#f97316', '🍽️', 1),
    ('Mercado',      'expense', '#22c55e', '🛒', 2),
    ('Moradia',      'expense', '#0ea5e9', '🏠', 3),
    ('Transporte',   'expense', '#6366f1', '🚗', 4),
    ('Saúde',        'expense', '#ef4444', '🩺', 5),
    ('Educação',     'expense', '#8b5cf6', '📚', 6),
    ('Lazer',        'expense', '#ec4899', '🎉', 7),
    ('Assinaturas',  'expense', '#14b8a6', '📺', 8),
    ('Compras',      'expense', '#eab308', '🛍️', 9),
    ('Outros',       'expense', '#64748b', '📦', 10),
    ('Salário',      'income',  '#16a34a', '💼', 1),
    ('Renda extra',  'income',  '#0d9488', '💡', 2),
    ('Rendimentos',  'income',  '#2563eb', '📈', 3),
    ('Outros',       'income',  '#64748b', '📦', 4)
  ) as c(name, kind, color, icon, ord)
  where p_user is not null;
$$;

revoke execute on function private.seed_default_categories(uuid) from public, anon, authenticated;

-- O cadastro passa a criar também as categorias padrão
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''), split_part(new.email, '@', 1))
  );
  insert into public.user_settings (user_id) values (new.id);
  perform private.seed_default_categories(new.id);
  return new;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;

-- Usuários que já existem e ainda não têm nenhuma categoria
select private.seed_default_categories(u.id)
from auth.users u
where not exists (select 1 from public.categories c where c.user_id = u.id);

-- ---------------------------------------------------------------------
-- Saldo atual das contas (considera apenas lançamentos pagos)
-- security_invoker: a view respeita as políticas RLS de quem consulta.
-- ---------------------------------------------------------------------
create or replace view public.account_balances
with (security_invoker = true)
as
select
  a.id as account_id,
  a.user_id,
  a.initial_balance_cents
    + coalesce(sum(
        case
          when t.kind = 'income' and t.account_id = a.id then t.amount_cents
          when t.kind in ('expense', 'card_payment', 'transfer') and t.account_id = a.id then -t.amount_cents
          when t.kind = 'transfer' and t.transfer_account_id = a.id then t.amount_cents
          else 0
        end
      ) filter (where t.paid), 0)::bigint as balance_cents
from public.accounts a
left join public.transactions t
  on t.account_id = a.id or t.transfer_account_id = a.id
group by a.id, a.user_id, a.initial_balance_cents;

revoke all on public.account_balances from anon;
grant select on public.account_balances to authenticated;
