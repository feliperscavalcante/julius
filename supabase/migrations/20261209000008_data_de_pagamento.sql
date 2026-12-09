-- =====================================================================
-- Julius: data de pagamento dos lançamentos
--
-- "date" continua sendo a data do lançamento (vencimento/competência),
-- usada em orçamentos, categorias e relatórios. "paid_on" é o dia em que
-- o lançamento foi efetivamente pago ou recebido, usado nos saldos e no
-- extrato. Uma conta de novembro paga em 9 de dezembro conta no orçamento
-- de novembro e mexe no saldo em 9 de dezembro.
-- =====================================================================

alter table public.transactions add column paid_on date;

-- Lançamentos já pagos: considera pagos na própria data
update public.transactions set paid_on = date where paid and paid_on is null;

-- Mantém a coerência mesmo se o app (ou uma versão antiga em cache) não
-- enviar a data: pago sem data = pago na data do lançamento; pendente = sem data.
create or replace function public.transactions_paid_on()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.paid then
    new.paid_on := coalesce(new.paid_on, new.date);
  else
    new.paid_on := null;
  end if;
  return new;
end;
$$;

create trigger transactions_paid_on before insert or update on public.transactions
  for each row execute function public.transactions_paid_on();

alter table public.transactions
  add constraint paid_on_shape check ((paid and paid_on is not null) or (not paid and paid_on is null));

-- Saldos do resumo e extrato buscam por data de pagamento
create index transactions_user_paid_on_idx on public.transactions (user_id, paid_on) where paid_on is not null;
