-- =====================================================================
-- Julius: schema inicial
-- Valores monetários em centavos (bigint). Datas de fatura sempre no
-- primeiro dia do mês (ex.: fatura de março/2027 = 2027-03-01).
-- As políticas de segurança (RLS) ficam na migração seguinte.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Tipos
-- ---------------------------------------------------------------------
create type public.account_type as enum ('checking', 'savings', 'wallet', 'investment', 'other');
create type public.category_kind as enum ('income', 'expense');
create type public.transaction_kind as enum ('income', 'expense', 'transfer', 'card_payment');
create type public.recurrence_type as enum ('none', 'fixed', 'installment');
create type public.theme_preference as enum ('system', 'light', 'dark');

-- ---------------------------------------------------------------------
-- Função utilitária: atualiza updated_at automaticamente
-- ---------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- Perfis (um por usuário do Supabase Auth)
-- ---------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

-- Cria o perfil e as preferências quando um usuário se cadastra.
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
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- Contas (corrente, poupança, carteira...)
-- ---------------------------------------------------------------------
create table public.accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  type public.account_type not null default 'checking',
  initial_balance_cents bigint not null default 0,
  color text not null default '#0f766e' check (color ~ '^#[0-9a-fA-F]{6}$'),
  icon text,
  include_in_total boolean not null default true,
  archived boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Permite chaves estrangeiras compostas (id, user_id), que impedem
  -- um usuário de apontar para a conta de outro.
  unique (id, user_id)
);

create index accounts_user_id_idx on public.accounts (user_id);
create trigger accounts_updated_at before update on public.accounts
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- Categorias e subcategorias
-- ---------------------------------------------------------------------
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  parent_id uuid,
  name text not null check (char_length(name) between 1 and 60),
  kind public.category_kind not null,
  color text not null default '#64748b' check (color ~ '^#[0-9a-fA-F]{6}$'),
  icon text,
  archived boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  check (parent_id is null or parent_id <> id),
  foreign key (parent_id, user_id) references public.categories (id, user_id)
);

create index categories_user_id_idx on public.categories (user_id);
create index categories_parent_idx on public.categories (parent_id, user_id);
create trigger categories_updated_at before update on public.categories
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- Cartões de crédito
-- ---------------------------------------------------------------------
create table public.credit_cards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  limit_cents bigint not null default 0 check (limit_cents >= 0),
  closing_day smallint not null check (closing_day between 1 and 31),
  due_day smallint not null check (due_day between 1 and 31),
  -- Conta usada por padrão para pagar a fatura
  payment_account_id uuid,
  color text not null default '#7c3aed' check (color ~ '^#[0-9a-fA-F]{6}$'),
  icon text,
  archived boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (payment_account_id, user_id) references public.accounts (id, user_id)
);

create index credit_cards_user_id_idx on public.credit_cards (user_id);
create index credit_cards_payment_account_idx on public.credit_cards (payment_account_id, user_id);
create trigger credit_cards_updated_at before update on public.credit_cards
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- Lançamentos
--   income / expense : em uma conta OU em um cartão (com mês da fatura)
--   transfer         : de account_id para transfer_account_id
--   card_payment     : pagamento da fatura (invoice_month) do cartão,
--                      saindo de account_id
-- ---------------------------------------------------------------------
create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind public.transaction_kind not null,
  description text not null check (char_length(description) between 1 and 120),
  amount_cents bigint not null check (amount_cents > 0),
  date date not null,
  paid boolean not null default true,

  account_id uuid,
  transfer_account_id uuid,
  credit_card_id uuid,
  invoice_month date,
  category_id uuid,

  -- Lançamentos fixos e parcelados de uma mesma série compartilham o grupo
  recurrence public.recurrence_type not null default 'none',
  recurrence_group_id uuid,
  installment_number smallint,
  installment_total smallint,

  notes text check (notes is null or char_length(notes) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  foreign key (account_id, user_id) references public.accounts (id, user_id),
  foreign key (transfer_account_id, user_id) references public.accounts (id, user_id),
  foreign key (credit_card_id, user_id) references public.credit_cards (id, user_id),
  foreign key (category_id, user_id) references public.categories (id, user_id),

  constraint invoice_month_is_first_day
    check (invoice_month is null or extract(day from invoice_month) = 1),

  constraint kind_shape check (
    case kind
      when 'income' then
        transfer_account_id is null
        and ((account_id is not null and credit_card_id is null and invoice_month is null)
          or (account_id is null and credit_card_id is not null and invoice_month is not null))
      when 'expense' then
        transfer_account_id is null
        and ((account_id is not null and credit_card_id is null and invoice_month is null)
          or (account_id is null and credit_card_id is not null and invoice_month is not null))
      when 'transfer' then
        account_id is not null and transfer_account_id is not null
        and account_id <> transfer_account_id
        and credit_card_id is null and invoice_month is null and category_id is null
      when 'card_payment' then
        account_id is not null and credit_card_id is not null and invoice_month is not null
        and transfer_account_id is null and category_id is null
    end
  ),

  constraint recurrence_shape check (
    case recurrence
      when 'none' then
        recurrence_group_id is null and installment_number is null and installment_total is null
      when 'fixed' then
        recurrence_group_id is not null and installment_number is null and installment_total is null
      when 'installment' then
        recurrence_group_id is not null
        and installment_total between 2 and 120
        and installment_number between 1 and installment_total
    end
  )
);

create index transactions_user_date_idx on public.transactions (user_id, date desc);
create index transactions_card_invoice_idx on public.transactions (credit_card_id, invoice_month)
  where credit_card_id is not null;
create index transactions_account_idx on public.transactions (account_id, user_id)
  where account_id is not null;
create index transactions_transfer_account_idx on public.transactions (transfer_account_id, user_id)
  where transfer_account_id is not null;
create index transactions_category_idx on public.transactions (category_id, user_id)
  where category_id is not null;
create index transactions_group_idx on public.transactions (recurrence_group_id)
  where recurrence_group_id is not null;
create index transactions_card_fk_idx on public.transactions (credit_card_id, user_id)
  where credit_card_id is not null;
create trigger transactions_updated_at before update on public.transactions
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- Objetivos
-- ---------------------------------------------------------------------
create table public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  target_cents bigint not null check (target_cents > 0),
  target_date date,
  -- Conta onde o dinheiro do objetivo é guardado (opcional)
  account_id uuid,
  color text not null default '#f59e0b' check (color ~ '^#[0-9a-fA-F]{6}$'),
  icon text,
  achieved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (account_id, user_id) references public.accounts (id, user_id)
);

create index goals_user_id_idx on public.goals (user_id);
create index goals_account_idx on public.goals (account_id, user_id) where account_id is not null;
create trigger goals_updated_at before update on public.goals
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- Preferências do usuário
-- ---------------------------------------------------------------------
create table public.user_settings (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  theme public.theme_preference not null default 'system',
  accent_color text not null default '#0f766e' check (accent_color ~ '^#[0-9a-fA-F]{6}$'),
  hide_values boolean not null default false,
  preferences jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create trigger user_settings_updated_at before update on public.user_settings
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- Pontos de restauração (cópia completa dos dados em JSON)
-- ---------------------------------------------------------------------
create table public.snapshots (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  label text not null check (char_length(label) between 1 and 80),
  data jsonb not null,
  created_at timestamptz not null default now()
);

create index snapshots_user_created_idx on public.snapshots (user_id, created_at desc);

-- ---------------------------------------------------------------------
-- Gatilho de cadastro (depois de criar profiles e user_settings)
-- ---------------------------------------------------------------------
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
