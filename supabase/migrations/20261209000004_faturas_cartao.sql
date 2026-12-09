-- =====================================================================
-- Julius: totais das faturas de cartão de crédito
--
-- Uma linha por cartão e mês de fatura (dia 1 do mês de vencimento):
--   purchases_cents : compras (despesas no cartão)
--   credits_cents   : estornos e créditos (receitas no cartão)
--   payments_cents  : pagamentos feitos para esta fatura
-- O total a pagar é purchases - credits; o que falta é total - payments.
-- security_invoker: a view respeita as políticas RLS de quem consulta.
-- =====================================================================

create or replace view public.credit_card_invoices
with (security_invoker = true)
as
select
  t.credit_card_id,
  t.user_id,
  t.invoice_month,
  coalesce(sum(t.amount_cents) filter (where t.kind = 'expense'), 0)::bigint as purchases_cents,
  coalesce(sum(t.amount_cents) filter (where t.kind = 'income'), 0)::bigint as credits_cents,
  coalesce(sum(t.amount_cents) filter (where t.kind = 'card_payment'), 0)::bigint as payments_cents
from public.transactions t
where t.credit_card_id is not null
group by t.credit_card_id, t.user_id, t.invoice_month;

revoke all on public.credit_card_invoices from anon;
grant select on public.credit_card_invoices to authenticated;
