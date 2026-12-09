-- =====================================================================
-- Julius: agendamento diário dos lembretes (rodar uma vez no SQL Editor)
--
-- Antes: a Edge Function "lembretes" publicada e os segredos
-- VAPID_PRIVATE_JWK e LEMBRETES_CRON_SECRET configurados.
-- Passo a passo completo em docs/lembretes.md.
-- =====================================================================

-- 1) Guarde no cofre do banco a MESMA senha usada em LEMBRETES_CRON_SECRET.
--    Troque COLE_A_SENHA_AQUI pela senha e rode esta linha uma única vez.
select vault.create_secret('COLE_A_SENHA_AQUI', 'julius_lembretes_cron');

-- 2) Extensões do agendador e das chamadas HTTP
create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

-- 3) Todo dia às 12h UTC = 9h em Brasília. Rodar de novo só atualiza o horário.
select cron.schedule(
  'julius-lembretes',
  '0 12 * * *',
  $$
  select net.http_post(
    url := 'https://udwjqflprzprnqfbsauw.supabase.co/functions/v1/lembretes',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'julius_lembretes_cron')
    ),
    body := '{"action":"daily"}'::jsonb,
    timeout_milliseconds := 30000
  );
  $$
);

-- Conferir depois: últimas execuções do agendador
-- select status, return_message, start_time from cron.job_run_details order by start_time desc limit 5;
