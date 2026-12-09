# Lembretes de vencimento (notificações)

Todo dia às 9h (Brasília), a função `lembretes` do Supabase monta um resumo por pessoa e envia uma notificação para os aparelhos em que ela ativou os lembretes.

## O que entra no resumo

- Despesas e receitas em conta **não pagas**, faturas de cartão com saldo a pagar.
- Avisos 2 dias antes, no dia do vencimento e 1, 3 e 7 dias depois.
- No máximo uma notificação por dia por pessoa; sem nada pendente, nada é enviado.
- Quem ativou "Ocultar valores" recebe o aviso sem os valores.

## Peças

| Peça                           | Onde                                                                         |
| ------------------------------ | ---------------------------------------------------------------------------- |
| Tabela dos aparelhos           | `supabase/migrations/20261209000009_lembretes_push.sql`                      |
| Função (código-fonte)          | `supabase/functions-src/lembretes.ts`                                        |
| Função (arquivo para publicar) | `supabase/functions/lembretes/index.ts`, gerado por `npm run build:function` |
| Regras do resumo (testadas)    | `src/features/reminders/digest.ts`                                           |
| Agendamento diário             | `supabase/setup/agendar-lembretes.sql`                                       |
| Recebimento no aparelho        | `public/push-sw.js`                                                          |

Depois de mudar a função ou as regras, rode `npm run build:function` e publique o novo `index.ts` no painel. O CI falha se o arquivo gerado estiver desatualizado.

## Configuração (uma vez)

Nenhuma chave passa pelo chat nem fica no código.

1. **Gerar as chaves.** No computador, abra o Julius no Chrome, aperte F12, vá em **Console**, digite `allow pasting` se o Chrome pedir, cole o código abaixo e aperte Enter. Ele mostra duas linhas: guarde as duas até o passo 2.

   ```js
   ;(async () => {
     const k = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])
     const j = await crypto.subtle.exportKey('jwk', k.privateKey)
     const jwk = JSON.stringify({ kty: j.kty, crv: j.crv, x: j.x, y: j.y, d: j.d })
     const senha = [...crypto.getRandomValues(new Uint8Array(24))].map((b) => b.toString(16).padStart(2, '0')).join('')
     console.log('VAPID_PRIVATE_JWK =\n' + jwk + '\n\nLEMBRETES_CRON_SECRET =\n' + senha)
   })()
   ```

2. **Segredos da função.** Supabase → **Edge Functions → Secrets** → adicione:
   - `VAPID_PRIVATE_JWK`: o texto que começa com `{"kty":"EC"` (inteiro, com as chaves `{ }`).
   - `LEMBRETES_CRON_SECRET`: a sequência de letras e números.

3. **Publicar a função.** **Edge Functions → Deploy a new function → Via Editor**:
   - Nome: `lembretes`.
   - Apague o código de exemplo e cole todo o conteúdo de `supabase/functions/lembretes/index.ts` (no GitHub, botão **Copy raw file**).
   - **Deploy function**.
   - Na função publicada, em **Details**, desligue **Enforce JWT Verification** (ou "Verify JWT") e salve. A função faz a própria verificação: a ação diária exige a senha e o teste exige estar logado.

4. **Tabela dos aparelhos.** **SQL Editor** → rode `supabase/migrations/20261209000009_lembretes_push.sql`.

5. **Agendamento.** **SQL Editor** → cole `supabase/setup/agendar-lembretes.sql`, troque `COLE_A_SENHA_AQUI` pela mesma senha do passo 2 e rode.

6. **Ativar no celular.** No Julius: **Preferências → Lembretes de vencimento → Ativar neste aparelho**, permita as notificações e toque em **Enviar teste**.

## Problemas comuns

- **"Os lembretes ainda não estão configurados no servidor"**: a função não foi publicada, o nome não é `lembretes` ou falta o segredo `VAPID_PRIVATE_JWK`.
- **Teste chega, resumo das 9h não**: confira o passo 5 com `select status, return_message from cron.job_run_details order by start_time desc limit 5;` e se a senha do Vault é igual a `LEMBRETES_CRON_SECRET`.
- **Trocar as chaves**: gere de novo (passo 1), atualize os segredos e ative os lembretes de novo em cada aparelho.
