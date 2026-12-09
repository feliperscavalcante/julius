import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'

export type PushState = 'unsupported' | 'ios-needs-install' | 'denied' | 'off' | 'on'

const FUNCTION = 'lembretes'

function base64UrlToBytes(s: string): Uint8Array<ArrayBuffer> {
  const pad = '='.repeat((4 - (s.length % 4)) % 4)
  const bin = atob((s + pad).replace(/-/g, '+').replace(/_/g, '/'))
  const out = new Uint8Array(new ArrayBuffer(bin.length))
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

async function callFunction<T>(action: string): Promise<T> {
  const { data, error } = await supabase.functions.invoke(FUNCTION, { body: { action } })
  if (error) {
    // A função devolve { error } com a explicação; o supabase-js guarda a resposta em context
    const ctx = (error as { context?: Response }).context
    const detail = ctx ? ((await ctx.json().catch(() => null)) as { error?: string } | null)?.error : null
    throw new Error(detail ?? 'Os lembretes ainda não estão configurados no servidor.')
  }
  return data as T
}

async function registration(): Promise<ServiceWorkerRegistration> {
  return navigator.serviceWorker.ready
}

function supported(): boolean {
  return (
    typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
  )
}

function isIosBrowser(): boolean {
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent)
  const standalone = (navigator as Navigator & { standalone?: boolean }).standalone === true
  return ios && !standalone
}

/** Lembretes neste aparelho: estado, ativar, desativar e teste. */
export function usePushReminders() {
  const [state, setState] = useState<PushState>('off')
  const [busy, setBusy] = useState(false)

  const refresh = useCallback(async () => {
    if (!supported()) return setState(isIosBrowser() ? 'ios-needs-install' : 'unsupported')
    if (Notification.permission === 'denied') return setState('denied')
    const sub = await (await registration()).pushManager.getSubscription()
    setState(sub ? 'on' : 'off')
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  async function enable() {
    setBusy(true)
    try {
      const permission = await Notification.requestPermission()
      if (permission !== 'granted') {
        await refresh()
        throw new Error('Sem permissão, o celular não deixa o Julius mostrar avisos.')
      }
      const answer = await callFunction<unknown>('public-key')
      const publicKey = (answer as { publicKey?: unknown } | null)?.publicKey
      if (typeof publicKey !== 'string' || publicKey.length < 80) {
        // Ex.: a função publicada ainda é o exemplo do Supabase ("Hello ...")
        const got = typeof answer === 'string' ? answer : JSON.stringify(answer)
        throw new Error(
          `A função "lembretes" respondeu sem a chave de notificação (veio: ${String(got).slice(0, 80)}). ` +
            'Confira se o código publicado é o do arquivo index.ts do Julius.',
        )
      }
      const reg = await registration()
      const sub =
        (await reg.pushManager.getSubscription()) ??
        (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64UrlToBytes(publicKey) }))
      const json = sub.toJSON()
      const { error } = await supabase.rpc('register_push_subscription', {
        p_endpoint: json.endpoint,
        p_p256dh: json.keys?.p256dh,
        p_auth: json.keys?.auth,
        p_user_agent: navigator.userAgent,
      })
      if (error) throw error
      setState('on')
    } finally {
      setBusy(false)
    }
  }

  async function disable() {
    setBusy(true)
    try {
      const sub = await (await registration()).pushManager.getSubscription()
      if (sub) {
        await supabase.from('push_subscriptions').delete().eq('endpoint', sub.endpoint)
        await sub.unsubscribe()
      }
      setState('off')
    } finally {
      setBusy(false)
    }
  }

  async function test() {
    setBusy(true)
    try {
      await callFunction('test')
    } finally {
      setBusy(false)
    }
  }

  return { state, busy, enable, disable, test }
}
