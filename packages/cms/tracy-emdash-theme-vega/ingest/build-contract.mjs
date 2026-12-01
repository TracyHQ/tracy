#!/usr/bin/env node
// Builds qa.contract.json for JA Vega. Every DECISION (pages, roles, interactions, strings) is in ingest/contract-spec.json;
// every NUMBER and every expected string is MEASURED ON THE SOURCE (the live Joomla site) into ingest/source-measures.json by
// ingest/measure-source.mjs. This script only joins the two, so the contract is reproducible without a browser:
//   node tools/qa-contract.mjs init <snapshot-folder> qa.contract.json --config template.config.json   # once: hashes the source files
//   node ingest/build-contract.mjs [--out qa.contract.json]
//   node tools/qa-contract.mjs qa.contract.json --source <snapshot-folder>
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { withPatches } from '../tools/qa-contract.mjs'

const args = process.argv.slice(2)
const OUT = args.includes('--out') ? args[args.indexOf('--out') + 1] : 'qa.contract.json'
const contract = JSON.parse(readFileSync(OUT, 'utf8'))
const config = JSON.parse(readFileSync('template.config.json', 'utf8'))
const spec = JSON.parse(readFileSync('ingest/contract-spec.json', 'utf8'))
const measures = JSON.parse(readFileSync('ingest/source-measures.json', 'utf8'))

const srcFile = (p) => (p === '/' ? 'index.html' : `${p.slice(1)}/index.html`)
const VARIANTS = spec.variants
contract.variants = contract.variants.filter((v) => VARIANTS.includes(v.id))
const ALL = contract.variants.map((v) => v.id)
const UI_PAGES = [...spec.pages]

contract.source.kind = 'url'
contract.source.parity = 'two-sided'
contract.design.theme = config.qa.theme

// ── rules: styles measured on the source, per variant ──────────────────────────────────────────────────
const roleById = Object.fromEntries(spec.roles.map((r) => [r[0], r]))
const pageRoles = (pg) => (pg.bare ? pg.roles : [...spec.base, ...pg.roles])
const styles = {}
for (const pg of UI_PAGES)
  for (const v of ALL)
    for (const id of pageRoles(pg)) {
      const m = measures.pages[pg.id]?.[v]?.[id]
      if (!m) continue
      const have = ((styles[id] ??= {})[v] ??= m.styles)
      if (JSON.stringify(have) !== JSON.stringify(m.styles))
        console.warn(
          `warning: role ${id} differs on the source between pages (${pg.id}, ${v}); the first page wins`
        )
    }
const used = new Set(UI_PAGES.flatMap(pageRoles))
contract.design.rules = [...used].map((id) => {
  const [, selector, , , optional] = roleById[id]
  const rule = { id, selector, source: 'index.html', styles: styles[id] ?? {} }
  if (optional) rule.optional = true
  else if (Object.keys(rule.styles).length !== ALL.length) {
    const missing = ALL.filter((v) => !rule.styles[v])
    throw new Error(`rule ${id} has no source element on ${missing.join(', ')}`)
  }
  return rule
})
for (const rule of contract.design.rules) {
  const pg = UI_PAGES.find((p) => pageRoles(p).includes(rule.id))
  rule.source = srcFile(pg.src)
}

// ── content: strings the SOURCE says (never read back from the running site) ──────────────────────────────
// L16: where the source page is not what the WordPress 1.1.16 precedent prints, WP decides, with its file as the citation
const WP_EXPECTED = {
  // page 189 of the WP database is titled "Tagged Items" (wp.sql wp_posts 189, post_name tagged-items)
  'tagged/masthead': 'Tagged Items',
  // templates/archive.html: wp:query-title type archive, showPrefix false = the term name; wp_terms 'business' is lowercase
  'tag/masthead': 'business'
}
const F = (pgId, [id, selector, , owner, binding, attribute = 'text']) => {
  const expected = WP_EXPECTED[`${pgId}/${id}`] ?? measures.content[pgId]?.[id]
  if (typeof expected !== 'string') throw new Error(`no source string for ${pgId}/${id}`)
  return {
    id,
    selector: `${selector} >> nth=0`,
    source: srcFile(UI_PAGES.find((p) => p.id === pgId).src),
    owner,
    binding,
    attribute,
    expected
  }
}

// ── interactions ──────────────────────────────────────────────────────────────
contract.interactions = {
  offcanvas: {
    trigger: '[data-offcanvas-open]',
    panel: '#vg-offcanvas .vg-offcanvas-panel',
    link: '#vg-offcanvas .vg-oc-menu a[href="/about-us"]',
    open: 'click',
    fullWidth: false
  },
  mega: {
    trigger: '.vg-menu-item[data-mega="services"] > .vg-menu-link',
    panel: '.vg-menu-item[data-mega="services"] > .vg-mega',
    link: '.vg-menu-item[data-mega="services"] .vg-mega a[href="/services/it-consultancy"]',
    open: 'hover'
  },
  accordion: {
    trigger: '.vg-acc > .vg-acc-card:nth-child(2) .vg-acc-btn',
    panel: '.vg-acc > .vg-acc-card:nth-child(2) .vg-acc-panel',
    link: '.vg-svc-cta a',
    open: 'click',
    persistent: true
  }
}

// ── pages ────────────────────────────────────────────────────────────────
const q = (s) => `"${s.replaceAll('"', '\\"')}"`
const PARITY = (pg) =>
  pg.bare ? ['ground'] : ['nav', 'footerTitle', 'ground', ...(pg.id === 'home' ? ['heroTitle'] : [])]
const common = { locale: 'en', states: ['default'] }
const mk = (pg, over = {}) => ({
  id: `en-${pg.id}`,
  path: pg.path,
  ...common,
  variants: ALL,
  status: pg.status ?? 200,
  identity: pg.identity ?? `h1:text-is(${q(measures.content[pg.id].h1 ?? measures.content[pg.id].title)})`,
  source: [srcFile(pg.src)],
  render: { view: `src/views/${pg.render.view}.astro`, collections: pg.render.cols },
  rules: pageRoles(pg),
  parity: PARITY(pg),
  content: pg.content.map((c) => F(pg.id, c)),
  ...over
})
contract.pages = UI_PAGES.map((pg) =>
  pg.id === 'not-found' ? mk(pg, { identity: '.vg-err-code', status: 404 }) : mk(pg)
)
const home = UI_PAGES.find((p) => p.id === 'home')
const svc = UI_PAGES.find((p) => p.id === 'svc-it')
const D = ALL.filter((v) => v.startsWith('1440'))
const M = ALL.filter((v) => v.startsWith('390') || v.startsWith('768'))
const twin = (suffix, key, variants, state, pg = home) =>
  mk(pg, {
    id: `en-${pg.id}-${suffix}`,
    path: `${pg.path}?ui=${key}`,
    render: undefined,
    variants,
    states: ['default', state]
  })
contract.pages.push(
  twin('offcanvas', 'menu', M, 'offcanvas'),
  twin('mega', 'nav', D, 'mega'),
  twin('accordion', 'faq', ALL, 'accordion', svc)
)

const ids = (re) => contract.pages.filter((p) => re.test(p.id)).map((p) => p.id)
const layout = (id, view, rep, pages, family, states = ['default']) => ({
  id,
  view,
  representative: rep,
  pages,
  states,
  ...(family ? { family } : {}),
  hasSource: true
})
contract.layouts = [
  layout('Home', 'src/views/Home.astro', 'en-home', ['en-home']),
  layout('Page', 'src/views/Page.astro', 'en-about', ['en-about', 'en-services']),
  layout(
    'Offcanvas',
    'src/components/site/Header.astro',
    'en-home-offcanvas',
    ['en-home-offcanvas'],
    undefined,
    ['default', 'offcanvas']
  ),
  layout('Mega', 'src/components/site/Header.astro', 'en-home-mega', ['en-home-mega'], undefined, [
    'default',
    'mega'
  ]),
  layout('Faq', 'src/views/Service.astro', 'en-svc-it-accordion', ['en-svc-it-accordion'], undefined, [
    'default',
    'accordion'
  ]),
  layout('Service', 'src/views/Service.astro', 'en-svc-it', ['en-svc-it'], 'detail'),
  layout(
    'List',
    'src/views/List.astro',
    'en-news',
    ['en-news', 'en-portfolio', 'en-portfolio-it', 'en-featured', 'en-tag'],
    'list'
  ),
  layout('Post', 'src/views/Post.astro', 'en-news-post', ['en-news-post', 'en-project'], 'detail'),
  layout('Contact', 'src/views/Contact.astro', 'en-contact', ['en-contact'], 'form'),
  layout('Authors', 'src/views/Authors.astro', 'en-authors', ['en-authors']),
  layout('Tagged', 'src/views/Tagged.astro', 'en-tagged', ['en-tagged']),
  layout('NotFound', 'src/views/NotFound.astro', 'en-not-found', ['en-not-found'])
]
void ids

contract.design.parity = {
  selectors: {
    nav: {
      site: '.vg-menu > .vg-menu-item:nth-child(1) > a',
      source: '#t4-header .navbar-nav > li:nth-child(1) > a'
    },
    footerTitle: { site: '.vg-footer-title', source: '#t4-footer .module-title span' },
    heroTitle: { site: '.vg-hero-title', source: '#t4-hero h1' },
    ground: 'body'
  },
  properties: ['font-size', 'font-weight', 'letter-spacing', 'padding-top', 'padding-left'],
  hexTolerance: 8,
  pxTolerance: 1
}
contract.design.images = { scope: 'body', placeholder: null }
contract.design.exceptions = spec.exceptions ?? []
delete contract.design.coverage
contract.fonts = {
  selectors: ['h1', 'h2', 'h3', 'p', 'a', 'button', 'span', 'li'],
  platform:
    'Chromium (Playwright). Local files served by Astro (src/fonts.json): Inter Tight 400, 500, 600 and 700.',
  allowed: { en: ['Inter Tight', 'Inter Tight Medium', 'Inter Tight SemiBold', 'Inter Tight Bold'] }
}
contract.capabilities = ['audit-log', 'seo', 'media', 'forms']
contract.reviews.forms = { mode: 'required' }
contract.visual = {
  stages: [
    { id: 'light-desktop', variants: ['1440-light'] },
    { id: 'light-tablet', variants: ['768-light'] },
    { id: 'light-responsive', variants: ['390-light'] },
    { id: 'dark-desktop', variants: ['1440-dark'] },
    { id: 'dark-tablet', variants: ['768-dark'] },
    { id: 'dark-responsive', variants: ['390-dark'] }
  ],
  shots: [
    {
      stages: ['light-desktop'],
      side: 'site',
      locales: ['en'],
      consumers: ['layout', 'typography', 'color', 'images', 'interaction']
    },
    {
      stages: ['light-tablet'],
      side: 'site',
      locales: ['en'],
      consumers: ['layout', 'typography', 'images']
    },
    {
      stages: ['light-responsive'],
      side: 'site',
      locales: ['en'],
      consumers: ['layout', 'typography', 'images']
    },
    { stages: ['dark-desktop'], side: 'site', locales: ['en'], consumers: ['color', 'layout'] },
    { stages: ['dark-tablet'], side: 'site', locales: ['en'], consumers: ['layout', 'color'] },
    { stages: ['dark-responsive'], side: 'site', locales: ['en'], consumers: ['layout', 'color'] },
    {
      stages: ['light-desktop', 'light-tablet', 'light-responsive'],
      side: 'source',
      locales: ['en'],
      consumers: ['layout', 'typography', 'images'],
      ownSourceOnly: true
    }
  ],
  fastGate: {
    add: [
      {
        page: 'en-contact',
        reason: 'Contact draws the form box (own components, not shared with the other pages)'
      }
    ]
  },
  renderInputs: [
    'src/styles/**',
    'src/layouts/Base.astro',
    'src/components/**',
    'src/lib/**',
    'astro.config.mjs',
    'template.config.json',
    'seed/seed.json',
    'public/**'
  ]
}

// ── source files: converted when a page reads them, otherwise excluded with the reason ───────────────────
const mapped = new Set(contract.pages.flatMap((p) => p.source))
const REASONS = [
  [
    /(^|\/)(login-form|registration-form|profile|smart-search)\//,
    'Joomla front-end accounts and smart search are not ported (DECISIONS D8)'
  ],
  [
    /^(error-page|offline-pages|typography|featured-articles|blog-detail|tagged-items|tag-[^/]+|author-listing)(\/|$)/,
    'Joomla system or utility page of the source (typography, error, offline, featured list, tag and author lists): not ported'
  ],
  [
    /^category-blog\/[^/]+\//,
    'one more news article: one detail view serves them all, the representative is the first article'
  ],
  [/^category-blog\/index~/, 'a further page of the news list: the same view as the first page'],
  [/^portfolio\/index~/, 'a further page of the portfolio list: the same view as the first page'],
  [/^portfolio\/[^/]+\/index~/, 'a further page of a portfolio category: the same view as the first page'],
  [
    /^portfolio\/[^/]+\/[^/]+\//,
    'one more project: one detail view serves them all, the representative is The Role of Machine Learning in Business Intelligence'
  ],
  [/^services\/cloud-services-2\//, 'a duplicate alias of /services/cloud-services (DECISIONS L2)'],
  [
    /^services\/[^/]+\//,
    'one more service page: one view serves them all, the representative is IT Consultancy'
  ],
  [/^portfolio\/[^/]+\/index\.html$/, 'one more portfolio category: the same view as the first category'],
  [/^index\.php\//, 'the same page as its SEF twin'],
  [/.*/, 'no built page reads this file']
]
for (const f of contract.source.files)
  if (mapped.has(f.path)) {
    f.disposition = 'converted'
    delete f.reason
  } else if (f.disposition === 'converted' || f.disposition === 'excluded') {
    f.disposition = 'excluded'
    f.reason = REASONS.find(([re]) => re.test(f.path))[1]
  }

contract.pending = []
contract.revision = (contract.revision ?? 0) + 1
contract.distribution = {
  include: withPatches([
    'package.json',
    'pnpm-lock.yaml',
    'pnpm-workspace.yaml',
    'template.config.json',
    'astro.config.mjs',
    'tsconfig.json',
    'components.json',
    'emdash-env.d.ts',
    'Dockerfile',
    'public',
    'seed',
    'src',
    'tools',
    'ingest',
    'contract',
    'tests',
    'docs',
    'README.md',
    'AGENTS.md',
    'PROVENANCE.md',
    'LICENSE',
    'artifact.json',
    '.env.example'
  ]),
  required: [
    'tools/qa.mjs',
    'tools/qa-contract.mjs',
    'tools/distribution.mjs',
    'tools/qa-receipt.mjs',
    'tools/admin-session.mjs',
    'tools/admin-roundtrip.mjs',
    'tools/recovery-check.mjs',
    'tools/clean-install.sh',
    'tools/personalize.mjs',
    'tools/forms.json',
    'seed/seed.json',
    'seed/media-map.json',
    'seed/field-map.json',
    'seed/questions.json',
    'seed/personalize.json'
  ].filter((p) => existsSync(p))
}
writeFileSync(OUT, JSON.stringify(contract, null, 2) + '\n')
console.log(
  `build-contract: ${contract.pages.length} pages, ${contract.design.rules.length} rules x ${ALL.length} variants, revision ${contract.revision}`
)
