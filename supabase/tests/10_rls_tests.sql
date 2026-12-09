-- Teste local das políticas RLS. NÃO rode no projeto Supabase real.
-- Uso: veja docs/banco-de-dados.md
\set ON_ERROR_STOP 1
-- Usuários
insert into auth.users (id, email, raw_user_meta_data) values
 ('11111111-1111-1111-1111-111111111111','felipe@x.com','{"display_name":"Felipe"}'),
 ('22222222-2222-2222-2222-222222222222','rayanne@x.com','{}'),
 ('33333333-3333-3333-3333-333333333333','intruso@x.com','{}');
select id, display_name from public.profiles order by 1;
select count(*) as settings from public.user_settings;

create or replace function pg_temp.as_user(u uuid) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', coalesce(u::text,''), false); end $$;
create or replace function pg_temp.expect_fail(sql text, label text) returns void language plpgsql as $$
begin
  begin execute sql; exception when others then raise notice 'OK (bloqueado) %: %', label, sqlerrm; return; end;
  raise exception 'FALHA: deveria ter bloqueado: %', label;
end $$;
create or replace function pg_temp.expect_rows(sql text, n int, label text) returns void language plpgsql as $$
declare c int; begin execute 'with q as ('||sql||') select count(*) from q' into c;
  if c <> n then raise exception 'FALHA %: esperado %, veio %', label, n, c; end if;
  raise notice 'OK %: % linha(s)', label, c; end $$;
grant execute on all functions in schema pg_temp to authenticated, anon;

-- Felipe cria dados
select pg_temp.as_user('11111111-1111-1111-1111-111111111111');
set role authenticated;
insert into accounts (id, name) values ('aaaaaaaa-0000-0000-0000-000000000001','Nubank conta');
insert into categories (id, name, kind) values ('cccccccc-0000-0000-0000-000000000001','Mercado','expense');
insert into credit_cards (id, name, closing_day, due_day, payment_account_id) values ('dddddddd-0000-0000-0000-000000000001','Nubank',3,10,'aaaaaaaa-0000-0000-0000-000000000001');
insert into transactions (kind, description, amount_cents, date, account_id, category_id) values ('expense','Feira',15000,'2026-12-05','aaaaaaaa-0000-0000-0000-000000000001','cccccccc-0000-0000-0000-000000000001');
insert into transactions (kind, description, amount_cents, date, credit_card_id, invoice_month, recurrence, recurrence_group_id, installment_number, installment_total)
 values ('expense','TV 1/3',100000,'2026-12-05','dddddddd-0000-0000-0000-000000000001','2027-01-01','installment',gen_random_uuid(),1,3);
insert into snapshots (label, data) values ('backup', '{}');
select pg_temp.expect_rows('select * from transactions', 2, 'Felipe vê os próprios lançamentos');
select public.share_with_email('RAYANNE@x.com ') as compartilhou;
reset role;

-- Checagens de formato (como postgres, sem RLS)
select pg_temp.expect_fail($$insert into transactions (user_id,kind,description,amount_cents,date,account_id,credit_card_id,invoice_month) values ('11111111-1111-1111-1111-111111111111','expense','x',1,'2026-12-01','aaaaaaaa-0000-0000-0000-000000000001','dddddddd-0000-0000-0000-000000000001','2027-01-01')$$, 'conta e cartão ao mesmo tempo');
select pg_temp.expect_fail($$insert into transactions (user_id,kind,description,amount_cents,date,credit_card_id,invoice_month) values ('11111111-1111-1111-1111-111111111111','expense','x',1,'2026-12-01','dddddddd-0000-0000-0000-000000000001','2027-01-15')$$, 'fatura fora do dia 1');
select pg_temp.expect_fail($$insert into transactions (user_id,kind,description,amount_cents,date,account_id) values ('11111111-1111-1111-1111-111111111111','expense','x',0,'2026-12-01','aaaaaaaa-0000-0000-0000-000000000001')$$, 'valor zero');
select pg_temp.expect_fail($$insert into transactions (user_id,kind,description,amount_cents,date,account_id,recurrence,recurrence_group_id,installment_number,installment_total) values ('11111111-1111-1111-1111-111111111111','expense','x',1,'2026-12-01','aaaaaaaa-0000-0000-0000-000000000001','installment',gen_random_uuid(),4,3)$$, 'parcela 4 de 3');

-- Rayanne (visualizadora)
select pg_temp.as_user('22222222-2222-2222-2222-222222222222');
set role authenticated;
select pg_temp.expect_rows('select * from transactions', 2, 'Rayanne vê lançamentos do Felipe');
select pg_temp.expect_rows('select * from accounts', 1, 'Rayanne vê contas do Felipe');
select pg_temp.expect_rows('select * from snapshots', 0, 'Rayanne NÃO vê backups do Felipe');
select pg_temp.expect_rows('select * from user_settings', 1, 'Rayanne vê só as próprias preferências');
select pg_temp.expect_rows('select * from profiles', 2, 'Rayanne vê o próprio perfil e o do Felipe');
select pg_temp.expect_rows($$update transactions set amount_cents = 1 returning 1$$, 0, 'Rayanne não altera lançamentos');
select pg_temp.expect_rows($$delete from accounts returning 1$$, 0, 'Rayanne não apaga contas');
select pg_temp.expect_fail($$insert into transactions (user_id,kind,description,amount_cents,date,account_id) values ('11111111-1111-1111-1111-111111111111','expense','x',1,'2026-12-01','aaaaaaaa-0000-0000-0000-000000000001')$$, 'Rayanne cria lançamento em nome do Felipe');
select pg_temp.expect_fail($$insert into transactions (kind,description,amount_cents,date,account_id) values ('expense','x',1,'2026-12-01','aaaaaaaa-0000-0000-0000-000000000001')$$, 'Rayanne usa conta do Felipe no próprio lançamento');
select pg_temp.expect_fail($$insert into shares (owner_id, viewer_id) values ('11111111-1111-1111-1111-111111111111','33333333-3333-3333-3333-333333333333')$$, 'Rayanne compartilha dados do Felipe com terceiro');
-- Rayanne cria os próprios dados normalmente
insert into accounts (name) values ('Conta Rayanne');
select pg_temp.expect_rows('select * from accounts', 2, 'Rayanne vê a própria conta + a do Felipe');
reset role;

-- Felipe não vê dados da Rayanne (ela não compartilhou)
select pg_temp.as_user('11111111-1111-1111-1111-111111111111');
set role authenticated;
select pg_temp.expect_rows('select * from accounts', 1, 'Felipe não vê conta da Rayanne sem compartilhamento');
reset role;

-- Intruso
select pg_temp.as_user('33333333-3333-3333-3333-333333333333');
set role authenticated;
select pg_temp.expect_rows('select * from transactions', 0, 'Intruso não vê nada');
select pg_temp.expect_rows('select * from profiles', 1, 'Intruso vê só o próprio perfil');
select pg_temp.expect_rows($$update profiles set display_name='hack' where id='11111111-1111-1111-1111-111111111111' returning 1$$, 0, 'Intruso não altera perfil alheio');
select pg_temp.expect_rows('select * from private.shared_owner_ids()', 0, 'Intruso: função privada não revela nada');
reset role;

-- Anônimo
select pg_temp.as_user(null);
set role anon;
select pg_temp.expect_fail('select * from transactions', 'anon lê lançamentos');
select pg_temp.expect_fail($$select public.share_with_email('a@b.com')$$, 'anon chama RPC');
reset role;

-- Rayanne sai do compartilhamento
select pg_temp.as_user('22222222-2222-2222-2222-222222222222');
set role authenticated;
delete from shares;
select pg_temp.expect_rows('select * from transactions', 0, 'Após sair, Rayanne não vê mais nada do Felipe');
reset role;
select 'TODOS OS TESTES PASSARAM' as resultado;

-- ---------------------------------------------------------------------
-- Categorias padrão e saldos (migração 3)
-- ---------------------------------------------------------------------
insert into auth.users (id, email) values ('44444444-4444-4444-4444-444444444444','novo@x.com');
select pg_temp.as_user('44444444-4444-4444-4444-444444444444');
set role authenticated;
select pg_temp.expect_rows('select * from categories', 14, 'Novo usuário recebe 14 categorias padrão');
insert into accounts (id, name, initial_balance_cents) values ('aaaaaaaa-0000-0000-0000-000000000044','Conta',100000), ('aaaaaaaa-0000-0000-0000-000000000045','Poupança',0);
insert into transactions (kind, description, amount_cents, date, account_id) values ('income','Salário',500000,'2026-12-05','aaaaaaaa-0000-0000-0000-000000000044');
insert into transactions (kind, description, amount_cents, date, account_id) values ('expense','Aluguel',150000,'2026-12-06','aaaaaaaa-0000-0000-0000-000000000044');
insert into transactions (kind, description, amount_cents, date, account_id, paid) values ('expense','Luz pendente',20000,'2026-12-20','aaaaaaaa-0000-0000-0000-000000000044', false);
insert into transactions (kind, description, amount_cents, date, account_id, transfer_account_id) values ('transfer','Guardar',50000,'2026-12-07','aaaaaaaa-0000-0000-0000-000000000044','aaaaaaaa-0000-0000-0000-000000000045');
select pg_temp.expect_rows($$select 1 from account_balances where account_id='aaaaaaaa-0000-0000-0000-000000000044' and balance_cents = 400000$$, 1, 'Saldo da conta = 1000 + 5000 - 1500 - 500 (pendente fora)');
select pg_temp.expect_rows($$select 1 from account_balances where account_id='aaaaaaaa-0000-0000-0000-000000000045' and balance_cents = 50000$$, 1, 'Saldo da poupança recebe a transferência');
reset role;
select pg_temp.as_user('33333333-3333-3333-3333-333333333333');
set role authenticated;
select pg_temp.expect_rows('select * from account_balances', 0, 'Intruso não vê saldos alheios');
reset role;
set role anon;
select pg_temp.expect_fail('select * from account_balances', 'anon lê saldos');
reset role;
select 'TESTES DA MIGRAÇÃO 3 PASSARAM' as resultado;

-- ---------------------------------------------------------------------
-- Faturas de cartão (migração 4)
-- ---------------------------------------------------------------------
select pg_temp.as_user('44444444-4444-4444-4444-444444444444');
set role authenticated;
insert into credit_cards (id, name, closing_day, due_day, payment_account_id, limit_cents) values ('dddddddd-0000-0000-0000-000000000044','Cartão',3,10,'aaaaaaaa-0000-0000-0000-000000000044',500000);
insert into transactions (kind, description, amount_cents, date, credit_card_id, invoice_month) values
  ('expense','Compra 1',30000,'2026-12-10','dddddddd-0000-0000-0000-000000000044','2027-01-01'),
  ('expense','Compra 2',20000,'2026-12-11','dddddddd-0000-0000-0000-000000000044','2027-01-01'),
  ('income','Estorno',5000,'2026-12-12','dddddddd-0000-0000-0000-000000000044','2027-01-01');
insert into transactions (kind, description, amount_cents, date, account_id, credit_card_id, invoice_month) values
  ('card_payment','Pagamento',45000,'2027-01-08','aaaaaaaa-0000-0000-0000-000000000044','dddddddd-0000-0000-0000-000000000044','2027-01-01');
select pg_temp.expect_rows($$select 1 from credit_card_invoices where invoice_month='2027-01-01' and purchases_cents=50000 and credits_cents=5000 and payments_cents=45000$$, 1, 'Fatura soma compras, estornos e pagamentos');
select pg_temp.expect_rows($$select 1 from account_balances where account_id='aaaaaaaa-0000-0000-0000-000000000044' and balance_cents = 355000$$, 1, 'Pagamento da fatura sai da conta (4000 - 450)');
reset role;
select pg_temp.as_user('33333333-3333-3333-3333-333333333333');
set role authenticated;
select pg_temp.expect_rows('select * from credit_card_invoices', 0, 'Intruso não vê faturas alheias');
reset role;
set role anon;
select pg_temp.expect_fail('select * from credit_card_invoices', 'anon lê faturas');
reset role;
select 'TESTES DA MIGRAÇÃO 4 PASSARAM' as resultado;

-- ---------------------------------------------------------------------
-- Pontos de restauração (migração 6)
-- ---------------------------------------------------------------------
select pg_temp.as_user('44444444-4444-4444-4444-444444444444');
set role authenticated;
create temp table if not exists ids (k text primary key, v uuid);
grant all on ids to authenticated;
insert into ids values ('snap', public.create_snapshot('Antes da bagunça'));
select pg_temp.expect_rows($$select 1 from snapshots where origin='manual' and jsonb_array_length(data->'transactions') = 8 and jsonb_array_length(data->'categories') = 14$$, 1, 'Ponto guarda todos os lançamentos e categorias');
-- Bagunça: apaga lançamentos, cria conta nova, muda nome de categoria
delete from transactions;
insert into accounts (name) values ('Conta criada depois');
update categories set name = 'Renomeada' where name = 'Mercado';
select pg_temp.expect_rows('select * from transactions', 0, 'Bagunça feita');
insert into ids values ('backup', public.restore_snapshot((select v from ids where k='snap')));
select pg_temp.expect_rows('select * from transactions', 8, 'Restauração devolve os lançamentos');
select pg_temp.expect_rows($$select * from accounts where name = 'Conta criada depois'$$, 0, 'Restauração remove o que foi criado depois');
select pg_temp.expect_rows($$select * from categories where name = 'Mercado'$$, 1, 'Restauração desfaz a renomeação');
select pg_temp.expect_rows($$select 1 from account_balances where account_id='aaaaaaaa-0000-0000-0000-000000000044' and balance_cents = 355000$$, 1, 'Saldo volta ao valor de antes');
select pg_temp.expect_rows($$select * from snapshots where origin='pre_restore'$$, 1, 'Cópia "antes de restaurar" criada automaticamente');
-- Desfazer a restauração usando a cópia automática
select public.restore_snapshot((select v from ids where k='backup'));
select pg_temp.expect_rows($$select * from accounts where name = 'Conta criada depois'$$, 1, 'Dá para desfazer a restauração');
-- Importado de outro usuário: user_id é reescrito para quem restaura
insert into snapshots (label, origin, data)
select 'Importado', 'import', jsonb_set(data, '{accounts}', (
  select jsonb_agg(e || '{"user_id":"11111111-1111-1111-1111-111111111111"}') from jsonb_array_elements(data->'accounts') e))
from snapshots where id = (select v from ids where k='snap');
select public.restore_snapshot((select id from snapshots where origin='import'));
select pg_temp.expect_rows($$select * from accounts where user_id <> '44444444-4444-4444-4444-444444444444'$$, 0, 'Importação grava tudo no usuário atual');
reset role;
-- Outro usuário não consegue restaurar o ponto de ninguém
select pg_temp.as_user('33333333-3333-3333-3333-333333333333');
set role authenticated;
select pg_temp.expect_fail($$select public.restore_snapshot('$$ || (select v from ids where k='snap') || $$')$$, 'Intruso restaura ponto alheio');
reset role;
set role anon;
select pg_temp.expect_fail($$select public.create_snapshot('x')$$, 'anon cria ponto');
reset role;
-- Limpeza: mantém só 8 automáticos
select pg_temp.as_user('44444444-4444-4444-4444-444444444444');
set role authenticated;
select public.create_snapshot('auto ' || g, 'auto') from generate_series(1, 12) g;
select pg_temp.expect_rows($$select * from snapshots where origin in ('auto','pre_restore')$$, 8, 'Guarda só os 8 automáticos mais recentes');
select pg_temp.expect_rows($$select * from snapshots where origin in ('manual','import')$$, 2, 'Manuais e importados nunca são apagados sozinhos');
reset role;
select 'TESTES DA MIGRAÇÃO 6 PASSARAM' as resultado;

-- ---------------------------------------------------------------------
-- Orçamentos (migração 7)
-- ---------------------------------------------------------------------
insert into ids values ('cat_other', (select id from categories where user_id = '22222222-2222-2222-2222-222222222222' limit 1));
select pg_temp.as_user('44444444-4444-4444-4444-444444444444');
set role authenticated;
insert into budgets (category_id, month, amount_cents)
select id, '2026-12-01', 40000 from categories where name = 'Mercado' and kind = 'expense';
select pg_temp.expect_fail($$insert into budgets (category_id, month, amount_cents) select id, '2026-12-01', 1 from categories where name = 'Mercado' and kind = 'expense'$$, 'Orçamento duplicado no mesmo mês');
select pg_temp.expect_fail($$insert into budgets (category_id, month, amount_cents) select id, '2026-12-15', 1 from categories where name = 'Lazer'$$, 'Mês fora do dia 1');
select pg_temp.expect_fail($$insert into budgets (category_id, month, amount_cents) values ((select v from ids where k = 'cat_other'), '2027-01-01', 1)$$, 'Orçamento com categoria de outra pessoa');
insert into ids values ('snap7', public.create_snapshot('Com orçamento'));
delete from budgets;
select public.restore_snapshot((select v from ids where k='snap7'));
select pg_temp.expect_rows('select * from budgets', 1, 'Ponto de restauração inclui orçamentos');
reset role;
select pg_temp.as_user('33333333-3333-3333-3333-333333333333');
set role authenticated;
select pg_temp.expect_rows('select * from budgets', 0, 'Intruso não vê orçamentos alheios');
reset role;
set role anon;
select pg_temp.expect_fail('select * from budgets', 'anon lê orçamentos');
reset role;
select 'TESTES DA MIGRAÇÃO 7 PASSARAM' as resultado;

-- ---------------------------------------------------------------------
-- Data de pagamento (migração 8)
-- ---------------------------------------------------------------------
select pg_temp.as_user('11111111-1111-1111-1111-111111111111');
set role authenticated;
select pg_temp.expect_rows($$select * from transactions where paid and paid_on is null$$, 0, 'Pagos antigos ganharam data de pagamento');
insert into transactions (id, kind, description, amount_cents, date, paid, account_id)
values ('eeeeeeee-0000-0000-0000-000000000008', 'expense', 'Luz de novembro', 9000, '2026-11-20', false, 'aaaaaaaa-0000-0000-0000-000000000001');
select pg_temp.expect_rows($$select * from transactions where id = 'eeeeeeee-0000-0000-0000-000000000008' and paid_on is null$$, 1, 'Pendente fica sem data de pagamento');
update transactions set paid = true, paid_on = '2026-12-09' where id = 'eeeeeeee-0000-0000-0000-000000000008';
select pg_temp.expect_rows($$select * from transactions where id = 'eeeeeeee-0000-0000-0000-000000000008' and paid_on = '2026-12-09' and date = '2026-11-20'$$, 1, 'Paga em outro dia mantém a data do lançamento');
update transactions set paid = false where id = 'eeeeeeee-0000-0000-0000-000000000008';
select pg_temp.expect_rows($$select * from transactions where id = 'eeeeeeee-0000-0000-0000-000000000008' and paid_on is null$$, 1, 'Voltar para pendente limpa a data de pagamento');
update transactions set paid = true where id = 'eeeeeeee-0000-0000-0000-000000000008';
select pg_temp.expect_rows($$select * from transactions where id = 'eeeeeeee-0000-0000-0000-000000000008' and paid_on = '2026-11-20'$$, 1, 'Pago sem data usa a data do lançamento');
insert into ids values ('snap8', public.create_snapshot('Com data de pagamento'));
select public.restore_snapshot((select v from ids where k='snap8'));
select pg_temp.expect_rows($$select * from transactions where id = 'eeeeeeee-0000-0000-0000-000000000008' and paid_on = '2026-11-20'$$, 1, 'Restauração preserva a data de pagamento');
reset role;
select 'TESTES DA MIGRAÇÃO 8 PASSARAM' as resultado;

-- ---------------------------------------------------------------------
-- Lembretes: aparelhos registrados (migração 9)
-- ---------------------------------------------------------------------
select pg_temp.as_user('11111111-1111-1111-1111-111111111111');
set role authenticated;
select public.register_push_subscription('https://push.exemplo/aparelho-1', 'chave', 'segredo', 'teste');
select pg_temp.expect_rows($$select * from push_subscriptions$$, 1, 'Dono vê o próprio aparelho');
reset role;
select pg_temp.as_user('22222222-2222-2222-2222-222222222222');
set role authenticated;
select pg_temp.expect_rows($$select * from push_subscriptions$$, 0, 'Outra pessoa não vê aparelhos alheios');
select pg_temp.expect_rows($$delete from push_subscriptions returning *$$, 0, 'Outra pessoa não apaga aparelhos alheios');
-- Mesmo celular, outra conta: o aparelho passa para quem está logado
select public.register_push_subscription('https://push.exemplo/aparelho-1', 'chave2', 'segredo2', 'teste');
select pg_temp.expect_rows($$select * from push_subscriptions where p256dh = 'chave2'$$, 1, 'Aparelho passa para a nova conta');
reset role;
select pg_temp.as_user('11111111-1111-1111-1111-111111111111');
set role authenticated;
select pg_temp.expect_rows($$select * from push_subscriptions$$, 0, 'Conta anterior deixa de ver o aparelho');
do $$ begin
  begin
    insert into push_subscriptions (endpoint, p256dh, auth) values ('https://push.exemplo/x', 'a', 'b');
    raise exception 'FALHA: insert direto deveria ser negado';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
select 'TESTES DA MIGRAÇÃO 9 PASSARAM' as resultado;
