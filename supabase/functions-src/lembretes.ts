/**
 * Edge Function "lembretes" (código-fonte).
 *
 * NÃO edite supabase/functions/lembretes/index.ts à mão: ele é gerado a
 * partir deste arquivo com `npm run build:function`, juntando a lógica
 * testada do app (src/features/reminders/digest.ts).
 *
 * Ações (corpo JSON { action }):
 * - "public-key": devolve a chave pública VAPID (o app precisa dela para registrar o aparelho).
 * - "test": envia um lembrete de teste para os aparelhos de quem chamou (exige login).
 * - "daily": resumo do dia para todo mundo (só com o cabeçalho x-cron-secret).
 *
 * Segredos (painel do Supabase > Edge Functions > Secrets):
 * - VAPID_PRIVATE_JWK: chave privada no formato JWK (JSON)
 * - LEMBRETES_CRON_SECRET: senha da tarefa diária (a mesma guardada no Vault)
 * SUPABASE_URL, SUPABASE_ANON_KEY e SUPABASE_SERVICE_ROLE_KEY já existem em toda função.
 */
import { buildPushHTTPRequest } from 'npm:@pushforge/builder@2.0.5'
import { createClient } from 'npm:@supabase/supabase-js@2'
import {
  buildDigest,
  reminderItems,
  reminderWindow,
  todayInSaoPaulo,
  type CardRow,
  type InvoiceRow,
  type PendingTransaction,
} from '../../src/features/reminders/digest'

const CONTACT = 'mailto:lembretes@julius.app'
const APP_URL = 'https://feliperscavalcante.github.io/julius/'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
}

function env(name: string): string {
  const v = Deno.env.get(name)
  if (!v) throw new Error(`Segredo ${name} não configurado`)
  return v
}

function privateJwk(): JsonWebKey {
  return JSON.parse(env('VAPID_PRIVATE_JWK')) as JsonWebKey
}

/** Chave pública no formato que o navegador espera: 0x04 + x + y, em base64url. */
function publicKeyFromJwk(jwk: JsonWebKey): string {
  const b64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))
  const x = b64(jwk.x!)
  const y = b64(jwk.y!)
  const raw = new Uint8Array(65)
  raw[0] = 4
  raw.set(x, 1)
  raw.set(y, 33)
  return btoa(String.fromCharCode(...raw))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')
}

const admin = () =>
  createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } })

interface Subscription {
  id: string
  user_id: string
  endpoint: string
  p256dh: string
  auth: string
}

/** Envia para os aparelhos; apaga os que o serviço de push diz não existirem mais. */
async function send(
  db: ReturnType<typeof admin>,
  subs: Subscription[],
  payload: { title: string; body: string; url: string },
): Promise<{ sent: number; removed: number }> {
  let sent = 0
  let removed = 0
  for (const s of subs) {
    try {
      const { endpoint, headers, body } = await buildPushHTTPRequest({
        privateJWK: privateJwk(),
        subscription: { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        message: { payload, adminContact: CONTACT, options: { ttl: 6 * 3600, urgency: 'normal', topic: 'lembretes' } },
      })
      const res = await fetch(endpoint, { method: 'POST', headers, body })
      if (res.status === 404 || res.status === 410) {
        await db.from('push_subscriptions').delete().eq('id', s.id)
        removed++
      } else if (res.ok) {
        await db.from('push_subscriptions').update({ last_sent_at: new Date().toISOString() }).eq('id', s.id)
        sent++
      } else {
        console.error('push falhou', res.status, await res.text())
      }
    } catch (err) {
      console.error('push erro', err)
    }
  }
  return { sent, removed }
}

async function daily(): Promise<Response> {
  const db = admin()
  const today = todayInSaoPaulo()
  const { from, to } = reminderWindow(today)

  const { data: subs, error: subsError } = await db
    .from('push_subscriptions')
    .select('id, user_id, endpoint, p256dh, auth')
  if (subsError) throw subsError
  const userIds = [...new Set((subs ?? []).map((s) => s.user_id))]
  if (userIds.length === 0) return json({ users: 0, sent: 0 })

  const [txs, invoices, cards, settings] = await Promise.all([
    db
      .from('transactions')
      .select('user_id, kind, description, amount_cents, date, paid, credit_card_id')
      .in('user_id', userIds)
      .eq('paid', false)
      .is('credit_card_id', null)
      .in('kind', ['expense', 'income'])
      .gte('date', from)
      .lte('date', to),
    db
      .from('credit_card_invoices')
      .select('user_id, credit_card_id, invoice_month, purchases_cents, credits_cents, payments_cents')
      .in('user_id', userIds)
      .gte('invoice_month', from.slice(0, 7) + '-01'),
    db.from('credit_cards').select('id, user_id, name, closing_day, due_day, archived').in('user_id', userIds),
    db.from('user_settings').select('user_id, hide_values').in('user_id', userIds),
  ])
  for (const r of [txs, invoices, cards, settings]) if (r.error) throw r.error

  let sent = 0
  let removed = 0
  for (const userId of userIds) {
    const mine = <T extends { user_id: string }>(rows: T[] | null) => (rows ?? []).filter((r) => r.user_id === userId)
    const items = reminderItems(
      mine(txs.data) as PendingTransaction[] & { user_id: string }[],
      mine(invoices.data) as InvoiceRow[] & { user_id: string }[],
      mine(cards.data) as CardRow[] & { user_id: string }[],
      today,
    )
    const hide = mine(settings.data)[0]?.hide_values ?? false
    const digest = buildDigest(items, today, hide)
    if (!digest) continue
    const result = await send(db, mine(subs as Subscription[]), {
      title: digest.title,
      body: digest.body,
      url: `${APP_URL}#/lancamentos`,
    })
    sent += result.sent
    removed += result.removed
  }
  return json({ today, users: userIds.length, sent, removed })
}

async function test(req: Request): Promise<Response> {
  const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '')
  if (!token) return json({ error: 'Entre na sua conta.' }, 401)
  const db = admin()
  const { data: user, error } = await db.auth.getUser(token)
  if (error || !user.user) return json({ error: 'Sessão inválida. Entre de novo.' }, 401)
  const { data: subs } = await db
    .from('push_subscriptions')
    .select('id, user_id, endpoint, p256dh, auth')
    .eq('user_id', user.user.id)
  if (!subs?.length) return json({ error: 'Nenhum aparelho com lembretes ativados.' }, 404)
  const result = await send(db, subs as Subscription[], {
    title: 'Julius · lembrete de teste',
    body: 'Tudo certo! Os lembretes chegam às 9h quando houver contas para pagar ou receber.',
    url: `${APP_URL}#/preferencias`,
  })
  return json(result)
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'Use POST' }, 405)
  try {
    const { action } = (await req.json().catch(() => ({}))) as { action?: string }
    if (action === 'public-key') return json({ publicKey: publicKeyFromJwk(privateJwk()) })
    if (action === 'test') return await test(req)
    if (action === 'daily') {
      if (req.headers.get('x-cron-secret') !== env('LEMBRETES_CRON_SECRET'))
        return json({ error: 'Não autorizado' }, 401)
      return await daily()
    }
    return json({ error: 'Ação desconhecida' }, 400)
  } catch (err) {
    console.error(err)
    return json({ error: err instanceof Error ? err.message : 'Erro inesperado' }, 500)
  }
})
