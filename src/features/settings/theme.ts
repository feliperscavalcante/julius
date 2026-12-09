/**
 * Aparência do app: tema (sistema, claro ou escuro) e cor de destaque.
 * As cores ficam em variáveis CSS (--accent-*), lidas por src/index.css.
 */

export type ThemePreference = 'system' | 'light' | 'dark'

export interface Accent {
  key: string
  label: string
  /** Valor guardado em user_settings.accent_color (tom 700, em hexadecimal) */
  hex: string
  shades: Record<'50' | '100' | '300' | '500' | '600' | '700' | '900', string>
}

// Tons da paleta do Tailwind (oklch)
export const ACCENTS: Accent[] = [
  {
    key: 'teal',
    label: 'Verde-azulado',
    hex: '#0f766e',
    shades: {
      '50': 'oklch(98.4% 0.014 180.72)',
      '100': 'oklch(95.3% 0.051 180.801)',
      '300': 'oklch(85.5% 0.138 181.071)',
      '500': 'oklch(70.4% 0.14 182.503)',
      '600': 'oklch(60% 0.118 184.704)',
      '700': 'oklch(51.1% 0.096 186.391)',
      '900': 'oklch(38.6% 0.063 188.416)',
    },
  },
  {
    key: 'blue',
    label: 'Azul',
    hex: '#1d4ed8',
    shades: {
      '50': 'oklch(97% 0.014 254.604)',
      '100': 'oklch(93.2% 0.032 255.585)',
      '300': 'oklch(80.9% 0.105 251.813)',
      '500': 'oklch(62.3% 0.214 259.815)',
      '600': 'oklch(54.6% 0.245 262.881)',
      '700': 'oklch(48.8% 0.243 264.376)',
      '900': 'oklch(37.9% 0.146 265.522)',
    },
  },
  {
    key: 'violet',
    label: 'Violeta',
    hex: '#6d28d9',
    shades: {
      '50': 'oklch(96.9% 0.016 293.756)',
      '100': 'oklch(94.3% 0.029 294.588)',
      '300': 'oklch(81.1% 0.111 293.571)',
      '500': 'oklch(60.6% 0.25 292.717)',
      '600': 'oklch(54.1% 0.281 293.009)',
      '700': 'oklch(49.1% 0.27 292.581)',
      '900': 'oklch(38% 0.189 293.745)',
    },
  },
  {
    key: 'rose',
    label: 'Rosa',
    hex: '#be123c',
    shades: {
      '50': 'oklch(96.9% 0.015 12.422)',
      '100': 'oklch(94.1% 0.03 12.58)',
      '300': 'oklch(81% 0.117 11.638)',
      '500': 'oklch(64.5% 0.246 16.439)',
      '600': 'oklch(58.6% 0.253 17.585)',
      '700': 'oklch(51.4% 0.222 16.935)',
      '900': 'oklch(41% 0.159 10.272)',
    },
  },
  {
    key: 'orange',
    label: 'Laranja',
    hex: '#c2410c',
    shades: {
      '50': 'oklch(98% 0.016 73.684)',
      '100': 'oklch(95.4% 0.038 75.164)',
      '300': 'oklch(83.7% 0.128 66.29)',
      '500': 'oklch(70.5% 0.213 47.604)',
      '600': 'oklch(64.6% 0.222 41.116)',
      '700': 'oklch(55.3% 0.195 38.402)',
      '900': 'oklch(40.8% 0.123 38.172)',
    },
  },
  {
    key: 'emerald',
    label: 'Verde',
    hex: '#047857',
    shades: {
      '50': 'oklch(97.9% 0.021 166.113)',
      '100': 'oklch(95% 0.052 163.051)',
      '300': 'oklch(84.5% 0.143 164.978)',
      '500': 'oklch(69.6% 0.17 162.48)',
      '600': 'oklch(59.6% 0.145 163.225)',
      '700': 'oklch(50.8% 0.118 165.612)',
      '900': 'oklch(37.8% 0.077 168.94)',
    },
  },
]

export const DEFAULT_ACCENT = ACCENTS[0]

export function accentByHex(hex: string | null | undefined): Accent {
  return ACCENTS.find((a) => a.hex.toLowerCase() === hex?.toLowerCase()) ?? DEFAULT_ACCENT
}

/** Resolve "sistema" para claro ou escuro conforme o aparelho. */
export function resolveDark(theme: ThemePreference): boolean {
  if (theme === 'dark') return true
  if (theme === 'light') return false
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false
}

/** Aplica tema e cor de destaque na página. */
export function applyTheme(theme: ThemePreference, accentHex: string | null | undefined) {
  const root = document.documentElement
  const dark = resolveDark(theme)
  root.classList.toggle('dark', dark)

  const accent = accentByHex(accentHex)
  for (const [shade, value] of Object.entries(accent.shades)) root.style.setProperty(`--accent-${shade}`, value)

  // Cor da barra do navegador/sistema no celular
  const meta = document.querySelector('meta[name="theme-color"]')
  meta?.setAttribute('content', dark ? '#0b1220' : accent.hex)
}

const CACHE_KEY = 'julius:aparencia'

export function readCachedAppearance(): { theme: ThemePreference; accent: string } {
  try {
    const parsed = JSON.parse(localStorage.getItem(CACHE_KEY) ?? '{}')
    return { theme: parsed.theme ?? 'system', accent: parsed.accent ?? DEFAULT_ACCENT.hex }
  } catch {
    return { theme: 'system', accent: DEFAULT_ACCENT.hex }
  }
}

export function cacheAppearance(theme: ThemePreference, accent: string) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ theme, accent }))
  } catch {
    // Sem armazenamento local: a preferência continua salva na conta
  }
}

/**
 * Chamado antes de o app renderizar, para não piscar o tema errado.
 * Também mantém o PDF dos relatórios sempre no tema claro.
 */
export function bootstrapTheme() {
  const { theme, accent } = readCachedAppearance()
  applyTheme(theme, accent)

  window.addEventListener('beforeprint', () => document.documentElement.classList.remove('dark'))
  window.addEventListener('afterprint', () => {
    const current = readCachedAppearance()
    applyTheme(current.theme, current.accent)
  })
}
