// @ts-check
import { mkdirSync, readFileSync } from 'node:fs'
import node from '@astrojs/node'
import react from '@astrojs/react'
import auditLog from '@emdash-cms/plugin-audit-log'
import { formsPlugin } from '@emdash-cms/plugin-forms'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, fontProviders } from 'astro/config'
import emdash, { local } from 'emdash/astro'
import { sqlite } from 'emdash/db'
import { emdashSmtp } from 'emdash-smtp'
import { fileURLToPath } from 'node:url'
import { hreflangPlugin } from './src/lib/hreflang.ts'
import { contentApi } from './tools/content-api/integration.mjs'
import { withLanguageSubsets } from './src/lib/font-subsets.mjs'

// The three families the design names (Space Grotesk headings, IBM Plex Sans body, JetBrains Mono
// labels). They are LOCAL files (`src/fonts/*.woff2`, SIL OFL 1.1, notice in `src/fonts/OFL.txt`) that Astro serves from the
// site itself: a build never asks Google (or any server) for a font, so every clean install gets the same files. Measured
// 5/12/2026: with `fontProviders.google()` one clean install of the same pack fetched another file set than the others
// ("Space Grotesk Light Medium" instead of "Space Grotesk Light") and the `browser` gate failed on every case.
const fonts = JSON.parse(readFileSync(new URL('./src/fonts.json', import.meta.url), 'utf8'))
// The EmDash admin draws in Noto Sans (`--font-emdash`). The integration would register it through Google Fonts at build time
// (`emdash({ fonts })`, default on), so `emdash()` below sets `fonts: false` and the same family is declared here from local files
// (`src/fonts-admin.json`, `src/fonts/noto-sans-*.woff2`): `admin.astro` draws `<Font cssVariable="--font-emdash">` whenever that
// variable is configured, so the admin looks unchanged. The storefront never loads it (`src/layouts/Base.astro` reads `fonts.json` only).
const adminFonts = JSON.parse(readFileSync(new URL('./src/fonts-admin.json', import.meta.url), 'utf8'))

// Runtime state lives under ./data (SQLite) and ./uploads (media), both gitignored. SQLite does not
// create a missing parent directory, and a clean checkout has neither — so they are created here,
// before the first request can fail with "unable to open database file" (same trap as Tracy Business).
const DATA_DIR = process.env.SITE_DATA_DIR ?? './data'
mkdirSync(DATA_DIR, { recursive: true })
mkdirSync('./uploads', { recursive: true })

export default defineConfig({
  output: 'server',
  adapter: node({ mode: 'standalone' }),
  // One locale, unprefixed. No `fallback`: it would turn real not-found answers into redirects.
  i18n: {
    defaultLocale: 'en',
    locales: ['en']
  },
  image: { layout: 'constrained', responsiveStyles: true },
  integrations: [
    react(),
    // Tracy's Content API reader (`tools/content-api`), on when the image says so (Dockerfile:
    // TRACY_CONTENT_API_SCALARS, 1 unless a build turns it off).
    ...(process.env.TRACY_CONTENT_API_SCALARS === '1'
      ? [contentApi({ root: new URL('./', import.meta.url) })]
      : []),
    emdash({
      database: sqlite({ url: `file:${DATA_DIR}/data.db` }),
      storage: local({ directory: './uploads', baseUrl: '/_emdash/api/media/file' }),
      toolbar: 'client',
      // No web font from the integration: its admin Noto Sans is declared locally in `fonts:` below (nothing is fetched at build).
      fonts: false,
      plugins: [
        auditLog,
        formsPlugin({ defaultSpamProtection: 'honeypot' }),
        emdashSmtp(),
        hreflangPlugin(fileURLToPath(new URL('./src/lib/hreflang-plugin.ts', import.meta.url)))
      ]
    })
  ],
  // Every font is also cut in the subsets of the languages Tracy writes (`font-subsets.mjs`, LANG-2): a site built in
  // Vietnamese later must not draw its letters from a base letter and a loose accent.
  fonts: withLanguageSubsets(fonts)
    .concat(adminFonts)
    .map((font) => ({
      provider: fontProviders.local(),
      name: font.name,
      cssVariable: font.cssVariable,
      options: { variants: font.variants },
      fallbacks: font.fallbacks,
      // The admin family keeps the integration's own default (an Arial-metrics fallback face); the design families set it false.
      ...(font.optimizedFallbacks === undefined ? {} : { optimizedFallbacks: font.optimizedFallbacks })
    })),
  vite: { plugins: [tailwindcss()] },
  devToolbar: { enabled: false }
})
