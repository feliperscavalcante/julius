-- =====================================================================
-- Julius: permissões explícitas para a Data API (supabase-js)
--
-- Desde 30/05/2026, projetos novos do Supabase não liberam
-- automaticamente as tabelas do schema public para os papéis da API.
-- Sem estes GRANTs, o app recebe "permission denied for table" (42501).
--
-- GRANT diz QUAIS tabelas o papel alcança; as políticas RLS continuam
-- decidindo QUAIS LINHAS cada usuário vê e altera. O papel anon
-- (visitante sem login) continua sem acesso a nada.
-- =====================================================================

grant usage on schema public to authenticated;

-- Tabelas financeiras: o RLS restringe ao dono (e leitura para compartilhados)
grant select, insert, update, delete on
  public.accounts,
  public.categories,
  public.credit_cards,
  public.transactions,
  public.goals
to authenticated;

-- Perfis são criados pelo gatilho de cadastro; o usuário só lê e altera
grant select, update on public.profiles to authenticated;

-- Preferências são criadas pelo gatilho de cadastro
grant select, update on public.user_settings to authenticated;

-- Pontos de restauração não são editados, só criados e apagados
grant select, insert, delete on public.snapshots to authenticated;

-- Compartilhamentos não são editados, só criados e apagados
grant select, insert, delete on public.shares to authenticated;

-- Views (já concedidas nas migrações anteriores; repetido por segurança)
grant select on public.account_balances, public.credit_card_invoices to authenticated;

-- Garante que visitantes sem login não alcançam nada
revoke all on all tables in schema public from anon;
