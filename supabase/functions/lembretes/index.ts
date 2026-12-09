// @ts-nocheck (GERADO por npm run build:function a partir de supabase/functions-src/lembretes.ts; não edite à mão)

// supabase/functions-src/lembretes.ts
import { buildPushHTTPRequest } from "npm:@pushforge/builder@2.0.5";
import { createClient } from "npm:@supabase/supabase-js@2";

// src/lib/dates.ts
function pad(n) {
  return String(n).padStart(2, "0");
}
function toIsoDate(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
function parseIso(iso) {
  const [year, month, day] = iso.split("-").map(Number);
  return { year, month, day };
}
function daysInMonth(year, month) {
  return new Date(year, month, 0).getDate();
}
function addDays(iso, days) {
  const { year, month, day } = parseIso(iso);
  return toIsoDate(new Date(year, month - 1, day + days));
}
var monthFormatter = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric" });
var dayFormatter = new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "numeric", month: "long" });
var shortFormatter = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });

// src/features/cards/invoice.ts
function clampDay(monthIso, day) {
  const { year, month } = parseIso(monthIso);
  const d = Math.min(day, daysInMonth(year, month));
  return `${year}-${String(month).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}
function invoiceDueDate(invoiceMonth, card) {
  return clampDay(invoiceMonth, card.due_day);
}

// src/features/reminders/digest.ts
var REMINDER_OFFSETS = [-2, 0, 1, 3, 7];
function daysLate(due, today) {
  const toUtc = (iso) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10));
  return Math.round((toUtc(today) - toUtc(due)) / 864e5);
}
function reminderWindow(today) {
  return { from: addDays(today, -Math.max(...REMINDER_OFFSETS)), to: addDays(today, -Math.min(...REMINDER_OFFSETS)) };
}
function reminderItems(transactions, invoices, cards, today) {
  const hits = (due) => REMINDER_OFFSETS.includes(daysLate(due, today));
  const items = [];
  for (const t of transactions) {
    if (t.paid || t.credit_card_id || t.kind !== "expense" && t.kind !== "income") continue;
    if (hits(t.date))
      items.push({ kind: t.kind, description: t.description, amount_cents: t.amount_cents, due: t.date });
  }
  const cardById = new Map(cards.filter((c) => !c.archived).map((c) => [c.id, c]));
  for (const i of invoices) {
    const card = cardById.get(i.credit_card_id);
    if (!card) continue;
    const remaining = i.purchases_cents - i.credits_cents - i.payments_cents;
    if (remaining <= 0) continue;
    const due = invoiceDueDate(i.invoice_month, card);
    if (hits(due)) items.push({ kind: "invoice", description: `Fatura ${card.name}`, amount_cents: remaining, due });
  }
  return items.sort((a, b) => a.due.localeCompare(b.due) || b.amount_cents - a.amount_cents);
}
function brl(cents) {
  return (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}
function when(item, today) {
  const late = daysLate(item.due, today);
  const income = item.kind === "income";
  if (late > 0)
    return income ? `Atrasada h\xE1 ${late} ${late === 1 ? "dia" : "dias"}` : `Vencida h\xE1 ${late} ${late === 1 ? "dia" : "dias"}`;
  if (late === 0) return income ? "Receber hoje" : "Vence hoje";
  return income ? `Receber em ${-late} dias` : `Vence em ${-late} dias`;
}
var MAX_LINES = 4;
function buildDigest(items, today, hideValues = false) {
  if (items.length === 0) return null;
  const lines = items.slice(0, MAX_LINES).map((i) => `${when(i, today)}: ${i.description}${hideValues ? "" : ` ${brl(i.amount_cents)}`}`);
  if (items.length > MAX_LINES) lines.push(`e mais ${items.length - MAX_LINES}`);
  const late = items.filter((i) => daysLate(i.due, today) > 0).length;
  const title = items.length === 1 ? "Julius \xB7 1 lembrete" : `Julius \xB7 ${items.length} lembretes${late ? ` (${late} ${late === 1 ? "atrasado" : "atrasados"})` : ""}`;
  return { title, body: lines.join("\n"), count: items.length };
}
function todayInSaoPaulo(now = /* @__PURE__ */ new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(now);
}

// supabase/functions-src/lembretes.ts
var CONTACT = "mailto:lembretes@julius.app";
var APP_URL = "https://feliperscavalcante.github.io/julius/";
var cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS"
};
function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { ...cors, "Content-Type": "application/json" } });
}
function env(name) {
  const v = Deno.env.get(name);
  if (!v) throw new Error(`Segredo ${name} n\xE3o configurado`);
  return v;
}
function privateJwk() {
  return JSON.parse(env("VAPID_PRIVATE_JWK"));
}
function publicKeyFromJwk(jwk) {
  const b64 = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
  const x = b64(jwk.x);
  const y = b64(jwk.y);
  const raw = new Uint8Array(65);
  raw[0] = 4;
  raw.set(x, 1);
  raw.set(y, 33);
  return btoa(String.fromCharCode(...raw)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
var admin = () => createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
async function send(db, subs, payload) {
  let sent = 0;
  let removed = 0;
  for (const s of subs) {
    try {
      const { endpoint, headers, body } = await buildPushHTTPRequest({
        privateJWK: privateJwk(),
        subscription: { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        message: { payload, adminContact: CONTACT, options: { ttl: 6 * 3600, urgency: "normal", topic: "lembretes" } }
      });
      const res = await fetch(endpoint, { method: "POST", headers, body });
      if (res.status === 404 || res.status === 410) {
        await db.from("push_subscriptions").delete().eq("id", s.id);
        removed++;
      } else if (res.ok) {
        await db.from("push_subscriptions").update({ last_sent_at: (/* @__PURE__ */ new Date()).toISOString() }).eq("id", s.id);
        sent++;
      } else {
        console.error("push falhou", res.status, await res.text());
      }
    } catch (err) {
      console.error("push erro", err);
    }
  }
  return { sent, removed };
}
async function daily() {
  const db = admin();
  const today = todayInSaoPaulo();
  const { from, to } = reminderWindow(today);
  const { data: subs, error: subsError } = await db.from("push_subscriptions").select("id, user_id, endpoint, p256dh, auth");
  if (subsError) throw subsError;
  const userIds = [...new Set((subs ?? []).map((s) => s.user_id))];
  if (userIds.length === 0) return json({ users: 0, sent: 0 });
  const [txs, invoices, cards, settings] = await Promise.all([
    db.from("transactions").select("user_id, kind, description, amount_cents, date, paid, credit_card_id").in("user_id", userIds).eq("paid", false).is("credit_card_id", null).in("kind", ["expense", "income"]).gte("date", from).lte("date", to),
    db.from("credit_card_invoices").select("user_id, credit_card_id, invoice_month, purchases_cents, credits_cents, payments_cents").in("user_id", userIds).gte("invoice_month", from.slice(0, 7) + "-01"),
    db.from("credit_cards").select("id, user_id, name, closing_day, due_day, archived").in("user_id", userIds),
    db.from("user_settings").select("user_id, hide_values").in("user_id", userIds)
  ]);
  for (const r of [txs, invoices, cards, settings]) if (r.error) throw r.error;
  let sent = 0;
  let removed = 0;
  for (const userId of userIds) {
    const mine = (rows) => (rows ?? []).filter((r) => r.user_id === userId);
    const items = reminderItems(
      mine(txs.data),
      mine(invoices.data),
      mine(cards.data),
      today
    );
    const hide = mine(settings.data)[0]?.hide_values ?? false;
    const digest = buildDigest(items, today, hide);
    if (!digest) continue;
    const result = await send(db, mine(subs), {
      title: digest.title,
      body: digest.body,
      url: `${APP_URL}#/lancamentos`
    });
    sent += result.sent;
    removed += result.removed;
  }
  return json({ today, users: userIds.length, sent, removed });
}
async function test(req) {
  const token = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return json({ error: "Entre na sua conta." }, 401);
  const db = admin();
  const { data: user, error } = await db.auth.getUser(token);
  if (error || !user.user) return json({ error: "Sess\xE3o inv\xE1lida. Entre de novo." }, 401);
  const { data: subs } = await db.from("push_subscriptions").select("id, user_id, endpoint, p256dh, auth").eq("user_id", user.user.id);
  if (!subs?.length) return json({ error: "Nenhum aparelho com lembretes ativados." }, 404);
  const result = await send(db, subs, {
    title: "Julius \xB7 lembrete de teste",
    body: "Tudo certo! Os lembretes chegam \xE0s 9h quando houver contas para pagar ou receber.",
    url: `${APP_URL}#/preferencias`
  });
  return json(result);
}
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Use POST" }, 405);
  try {
    const { action } = await req.json().catch(() => ({}));
    if (action === "public-key") return json({ publicKey: publicKeyFromJwk(privateJwk()) });
    if (action === "test") return await test(req);
    if (action === "daily") {
      if (req.headers.get("x-cron-secret") !== env("LEMBRETES_CRON_SECRET"))
        return json({ error: "N\xE3o autorizado" }, 401);
      return await daily();
    }
    return json({ error: "A\xE7\xE3o desconhecida" }, 400);
  } catch (err) {
    console.error(err);
    return json({ error: err instanceof Error ? err.message : "Erro inesperado" }, 500);
  }
});
