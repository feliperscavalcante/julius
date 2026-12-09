import { useEffect, useRef } from 'react'

/*
 * Gesto/botão "voltar" do celular.
 *
 * 1. Janelas (formulário, menus, listas de escolha) entram no histórico ao abrir:
 *    voltar fecha a janela de cima em vez de sair do app.
 * 2. No app instalado, voltar na primeira tela pede uma confirmação: é preciso
 *    voltar de novo em até 2 segundos para fechar.
 *
 * As entradas copiam o estado atual do histórico (inclusive o índice do roteador),
 * então o React Router enxerga a mesma tela e não navega.
 */

const MARK = 'juliusOverlay'
const BASE = 'juliusBase'
const GUARD = 'juliusGuard'

type HistoryState = Record<string, unknown> | null
const state = (): HistoryState => (window.history.state as HistoryState) ?? null
const depth = () => Number(state()?.[MARK] ?? 0)
/** Estado atual sem a marca da primeira tela (cópias não podem herdá-la) */
const copy = (): Record<string, unknown> => {
  const { [BASE]: _base, ...rest } = state() ?? {}
  void _base
  return rest
}

let nextId = 0
/** O próprio app pediu history.back() (fechar pelo X): esse 'voltar' não conta como gesto */
let selfBack = false
/** Entrada de uma janela que acabou de fechar pelo X e ainda vai sair do histórico */
let pendingRemoval: number | null = null
const stack: { id: number; close: () => void }[] = []

if (typeof window !== 'undefined') {
  window.addEventListener('popstate', () => {
    // Libera depois que os outros ouvintes deste mesmo evento rodarem
    if (selfBack) setTimeout(() => (selfBack = false), 0)
    // Fecha, de cima para baixo, as janelas cuja entrada saiu do histórico
    while (stack.length && stack[stack.length - 1].id > depth()) stack.pop()!.close()
  })
}

/** Enquanto `open`, voltar chama `onClose` (e só fecha esta janela se ela for a de cima). */
export function useBackToClose(open: boolean, onClose: () => void) {
  const closeRef = useRef(onClose)
  useEffect(() => {
    closeRef.current = onClose
  })

  useEffect(() => {
    if (!open) return
    const id = ++nextId
    const entry = { id, close: () => closeRef.current() }
    stack.push(entry)
    if (pendingRemoval !== null && depth() === pendingRemoval) {
      // A janela anterior acabou de fechar e outra abre no mesmo toque (ex.: menu do "+"
      // abrindo o formulário): reaproveita a entrada em vez de empilhar outra.
      pendingRemoval = null
      window.history.replaceState({ ...copy(), [MARK]: id }, '')
    } else {
      window.history.pushState({ ...copy(), [MARK]: id }, '')
    }

    return () => {
      const i = stack.indexOf(entry)
      if (i === -1) return // já saiu pelo "voltar"
      stack.splice(i, 1)
      // Fechou pelo X/Salvar: tira a entrada do histórico, se ela ainda for a atual.
      // Se o app navegou para outra tela no mesmo toque, deixa como está.
      pendingRemoval = id
      setTimeout(() => {
        if (pendingRemoval !== id) return // reaproveitada por outra janela
        pendingRemoval = null
        if (state()?.[MARK] === id) {
          selfBack = true
          window.history.back()
        }
      }, 0)
    }
  }, [open])
}

/** Só no app instalado: voltar na primeira tela avisa em vez de fechar. */
export function useDoubleBackToExit(enabled: boolean, warn: () => void) {
  const warnRef = useRef(warn)
  useEffect(() => {
    warnRef.current = warn
  })

  useEffect(() => {
    if (!enabled) return
    let rearm: ReturnType<typeof setTimeout> | undefined
    const guard = () => window.history.pushState({ ...copy(), [GUARD]: true, [MARK]: 0 }, '')

    // Marca a entrada inicial e coloca uma "trava" acima dela
    if (!state()?.[GUARD] && !state()?.[BASE]) {
      window.history.replaceState({ ...state(), [BASE]: true }, '')
      guard()
    }

    function onPop() {
      if (selfBack) {
        // Fechar uma janela pelo X levou de volta à primeira tela: repõe a trava sem avisar
        if (state()?.[BASE]) guard()
        return
      }
      if (!state()?.[BASE]) return
      warnRef.current()
      // Sem novo "voltar" em 2 s, a trava volta e o próximo "voltar" avisa de novo
      clearTimeout(rearm)
      rearm = setTimeout(() => {
        if (state()?.[BASE]) guard()
      }, 2000)
    }
    window.addEventListener('popstate', onPop)
    return () => {
      window.removeEventListener('popstate', onPop)
      clearTimeout(rearm)
    }
  }, [enabled])
}
