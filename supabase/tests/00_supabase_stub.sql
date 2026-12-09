-- Simula o mínimo do Supabase (roles, auth.users, auth.uid()) num Postgres local.
-- NÃO rode no projeto Supabase real.
-- Simula o essencial do Supabase
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create schema auth;
create table auth.users (id uuid primary key default gen_random_uuid(), email text unique, raw_user_meta_data jsonb default '{}');
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema auth to anon, authenticated;
grant execute on function auth.uid() to anon, authenticated;
grant usage on schema public to anon, authenticated;
-- Projetos criados a partir de 30/05/2026 NÃO concedem acesso automático
-- às tabelas novas do schema public (changelog Supabase #45329).
-- Por isso este stub não define default privileges: as migrações precisam
-- conceder tudo explicitamente, como no projeto real.
