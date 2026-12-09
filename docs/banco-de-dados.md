# Banco de dados

O Julius usa o Postgres do Supabase. Toda a estrutura fica em `supabase/migrations/`, em arquivos SQL numerados pela data. Eles devem ser aplicados **em ordem**, uma única vez cada.

## Como aplicar as migrações

### Pelo painel do Supabase (mais simples)

1. Abra o projeto no Supabase e vá em **SQL Editor → New query**.
2. Copie o conteúdo do primeiro arquivo de `supabase/migrations/`, cole e clique em **Run**.
3. Repita com o próximo arquivo, na ordem dos nomes.
4. Confira em **Table Editor** se as tabelas aparecem com o selo de RLS ativo.

> Aplique o schema e as políticas RLS juntos. Entre um e outro, as tabelas ficam sem proteção.

> **Permissões (GRANT):** projetos do Supabase criados a partir de 30/05/2026 não liberam tabelas novas para a API automaticamente. Toda tabela nova precisa de `grant ... to authenticated` na própria migração, senão o app recebe `permission denied for table` (erro 42501). O GRANT libera a tabela; o RLS continua decidindo quais linhas cada usuário vê.

### Pela Supabase CLI (opcional)

```bash
npx supabase link --project-ref <id-do-projeto>
npx supabase db push
```

## Modelo de dados

| Tabela                        | O que guarda                                                                                                    |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `profiles`                    | Nome de exibição de cada usuário. Criado automaticamente no cadastro.                                           |
| `accounts`                    | Contas: corrente, poupança, carteira, investimento.                                                             |
| `categories`                  | Categorias de receita e despesa, com subcategorias (`parent_id`). 14 categorias padrão são criadas no cadastro. |
| `credit_cards`                | Cartões com limite, dia de fechamento e dia de vencimento.                                                      |
| `transactions`                | Todos os lançamentos (ver tipos abaixo).                                                                        |
| `goals`                       | Objetivos financeiros.                                                                                          |
| `user_settings`               | Tema, cor e preferências. Criado automaticamente no cadastro.                                                   |
| `snapshots`                   | Pontos de restauração: cópia dos dados em JSON.                                                                 |
| `shares`                      | Quem pode visualizar os dados de quem.                                                                          |
| `credit_card_invoices` (view) | Totais de cada fatura: compras, estornos e pagamentos. Respeita o RLS de quem consulta.                         |
| `account_balances` (view)     | Saldo atual de cada conta, somando só lançamentos pagos. Respeita o RLS de quem consulta.                       |

### Tipos de lançamento (`transactions.kind`)

| Tipo                           | Campos obrigatórios                                            |
| ------------------------------ | -------------------------------------------------------------- |
| `income` / `expense` em conta  | `account_id`                                                   |
| `income` / `expense` no cartão | `credit_card_id` e `invoice_month`                             |
| `transfer`                     | `account_id` (origem) e `transfer_account_id` (destino)        |
| `card_payment`                 | `account_id` (de onde sai), `credit_card_id` e `invoice_month` |

### Regras de formato garantidas pelo banco

- Valores em **centavos inteiros** e sempre positivos. O tipo do lançamento define se entra ou sai.
- `invoice_month` é sempre o **dia 1** do mês da fatura (ex.: `2027-03-01`).
- Parcelados (`recurrence = 'installment'`) têm grupo, número e total de parcelas coerentes (até 120x).
- Um lançamento não pode apontar para conta, cartão ou categoria de outro usuário (chaves estrangeiras compostas por `id` e `user_id`).

## Pontos de restauração

- `create_snapshot(label, origin)` guarda em `snapshots.data` (JSON) todas as contas, categorias, cartões, lançamentos, objetivos e orçamentos de quem chama.
- `restore_snapshot(id)` cria antes um ponto "Antes de restaurar", apaga os dados financeiros atuais e recria os do ponto, **tudo numa única transação**: ou funciona por completo, ou nada muda.
- Origens: `manual`, `auto` (semanal), `pre_restore` e `import` (arquivo enviado pelo usuário). São mantidos só os 8 automáticos mais recentes; manuais e importados nunca são apagados sozinhos.
- Preferências e compartilhamentos não fazem parte do ponto de restauração.
- O formato tem um campo `version` (hoje 1), para permitir mudanças futuras no schema.

## Data do lançamento e dia do pagamento

- `date`: data do lançamento (vencimento/competência). Orçamentos, categorias, relatórios e faturas usam esta data.
- `paid_on`: dia em que foi pago ou recebido. Saldos do resumo e extrato usam esta data.
- Gatilho `transactions_paid_on` (migração 8): pendente fica com `paid_on` nulo; pago sem `paid_on` recebe a própria `date`.

## Regras da fatura do cartão

- A fatura é identificada pelo **mês de vencimento** (`invoice_month`, sempre dia 1).
- Compra feita **antes** do dia de fechamento entra na fatura que fecha naquele mês. No dia do fechamento ou depois, vai para a seguinte.
- Se o dia de vencimento é maior que o de fechamento (fecha 3, vence 10), a fatura vence no mesmo mês em que fecha. Senão (fecha 25, vence 5), vence no mês seguinte.
- Compras no cartão não afetam o saldo das contas. Quem tira dinheiro da conta é o pagamento da fatura (`card_payment`).
- A lógica fica em `src/features/cards/invoice.ts`, com testes.

## Segurança (RLS)

| Quem                          | Dados financeiros       | Preferências e backups | Perfis                |
| ----------------------------- | ----------------------- | ---------------------- | --------------------- |
| Dono                          | Lê, cria, altera, apaga | Lê e altera            | Lê e altera o próprio |
| Quem recebeu compartilhamento | **Só lê**               | Não vê                 | Lê o nome do dono     |
| Outro usuário logado          | Não vê                  | Não vê                 | Não vê                |
| Visitante sem login           | Sem acesso              | Sem acesso             | Sem acesso            |

Para compartilhar, o app chama a função `share_with_email('email@exemplo.com')`. Quem compartilhou pode revogar, e quem recebe pode sair do compartilhamento, apagando a linha em `shares`.

## Testes das políticas

Os testes em `supabase/tests/` rodam num **Postgres local**, nunca no projeto real. Eles simulam o Supabase e verificam cada regra da tabela acima.

```bash
createdb julius_teste
psql -d julius_teste -f supabase/tests/00_supabase_stub.sql
for f in supabase/migrations/*.sql; do psql -d julius_teste -v ON_ERROR_STOP=1 -f "$f"; done
psql -d julius_teste -f supabase/tests/10_rls_tests.sql
```

O último comando termina com `TODOS OS TESTES PASSARAM`.
