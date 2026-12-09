-- =====================================================================
-- Julius: lembretes de vencimento por notificação (Web Push)
--
-- Cada aparelho que ativa os lembretes vira uma linha em
-- push_subscriptions. A função "lembretes" (Edge Function) roda todo
-- dia às 9h (horário de Brasília), monta um resumo por pessoa e envia
-- para os aparelhos dela. O agendamento fica em
-- supabase/setup/agendar-lembretes.sql, porque depende de um segredo
-- guardado no Vault.
-- =====================================================================

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- Endereço do serviço de push do navegador: identifica o aparelho
  endpoint text not null unique check (endpoint like 'https://%'),
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now(),
  last_sent_at timestamptz
);

create index push_subscriptions_user_idx on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;

create policy "Cada pessoa vê os próprios aparelhos"
  on public.push_subscriptions for select to authenticated
  using (user_id = (select auth.uid()));

create policy "Cada pessoa remove os próprios aparelhos"
  on public.push_subscriptions for delete to authenticated
  using (user_id = (select auth.uid()));

grant select, delete on public.push_subscriptions to authenticated;

-- Registrar passa por esta função: se o mesmo celular trocar de conta,
-- o aparelho passa para quem está logado agora (o endpoint é único).
create or replace function public.register_push_subscription(
  p_endpoint text,
  p_p256dh text,
  p_auth text,
  p_user_agent text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Entre na sua conta para ativar os lembretes.' using errcode = '42501';
  end if;
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth, user_agent)
  values (auth.uid(), p_endpoint, p_p256dh, p_auth, left(p_user_agent, 300))
  on conflict (endpoint) do update
    set user_id = excluded.user_id,
        p256dh = excluded.p256dh,
        auth = excluded.auth,
        user_agent = excluded.user_agent;
end;
$$;

revoke all on function public.register_push_subscription(text, text, text, text) from public, anon;
grant execute on function public.register_push_subscription(text, text, text, text) to authenticated;

-- A função de lembretes usa o papel service_role (só existe no servidor).
-- Projetos novos não liberam tabelas automaticamente, então concedemos
-- apenas a leitura do que o resumo precisa.
grant usage on schema public to service_role;
grant select on
  public.transactions,
  public.credit_cards,
  public.credit_card_invoices,
  public.user_settings
to service_role;
grant select, update, delete on public.push_subscriptions to service_role;
