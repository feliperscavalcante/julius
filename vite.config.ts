import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'
import { VitePWA } from 'vite-plugin-pwa'

// O app é publicado em https://feliperscavalcante.github.io/julius/
const BASE = '/julius/'

export default defineConfig({
  base: BASE,
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      // A nova versão espera o toque em "Atualizar" (AppStatus)
      registerType: 'prompt',
      includeAssets: ['favicon.svg', 'icons/apple-touch-icon.png'],
      manifest: {
        id: BASE,
        name: 'Julius: finanças pessoais',
        short_name: 'Julius',
        description:
          'Controle de finanças pessoais com contas, cartões de crédito, faturas, orçamentos e objetivos, sincronizado entre celular e computador.',
        categories: ['finance', 'productivity'],
        lang: 'pt-BR',
        start_url: BASE,
        scope: BASE,
        display: 'standalone',
        display_override: ['standalone', 'minimal-ui'],
        orientation: 'portrait',
        background_color: '#f8fafc',
        theme_color: '#0f766e',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        shortcuts: [
          {
            name: 'Novo lançamento',
            short_name: 'Lançar',
            url: `${BASE}#/?novo=1`,
            icons: [{ src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
          },
          { name: 'Lançamentos', url: `${BASE}#/lancamentos` },
          { name: 'Calendário', url: `${BASE}#/calendario` },
        ],
        screenshots: [
          {
            src: 'screenshots/resumo-celular.png',
            sizes: '1080x2340',
            type: 'image/png',
            form_factor: 'narrow',
            label: 'Resumo do mês com saldo atual e previsto',
          },
          {
            src: 'screenshots/calendario-celular.png',
            sizes: '1080x2340',
            type: 'image/png',
            form_factor: 'narrow',
            label: 'Calendário de lançamentos e vencimentos',
          },
          {
            src: 'screenshots/resumo-computador.png',
            sizes: '1920x1080',
            type: 'image/png',
            form_factor: 'wide',
            label: 'Resumo no computador',
          },
        ],
      },
      workbox: {
        // Dados financeiros nunca ficam no cache do service worker:
        // somente os arquivos estáticos do app.
        navigateFallback: `${BASE}index.html`,
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        // As capturas de tela só servem para a janela de instalação
        globIgnores: ['**/screenshots/**'],
        // Notificações dos lembretes (public/push-sw.js)
        importScripts: ['push-sw.js'],
      },
    }),
  ],
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
})
