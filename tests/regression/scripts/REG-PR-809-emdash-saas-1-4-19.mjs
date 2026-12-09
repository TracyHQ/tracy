/**
 * REG-PR-809-emdash-saas-1-4-19: Tracy SaaS EmDash 1.4.19 declares every standard role variable (no unresolved spot in
 * its role scan), says which demo text each rule of seed/personalize.json writes, reads the breadcrumb words from the
 * interface words, and has its repo side (contracts/1.4.19, road rows). One `ok -`/`not ok -` line per `expect` of the
 * case. No database, no stand, no network.
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { checks, nodeTest, ROOT } from './lib.mjs'

const PKG = 'packages/cms/tracy-emdash-theme-saas'
const c = checks()
const text = (rel) => readFileSync(join(ROOT, rel), 'utf8')
const json = (rel) => JSON.parse(text(rel))
const load = (rel) => import(pathToFileURL(join(ROOT, rel)).href)

// S1: the role scan holds nothing VARS-1 would hold.
const { roleScanBlockers } = await load('packages/design/tracy-ds-slot/src/release-role-scan.mjs')
const { scanTemplate } = await load('packages/design/tracy-ds-slot/src/role-scan/index.mjs')
const { buildReport } = await load('packages/design/tracy-ds-slot/src/role-scan/report.mjs')
const report = buildReport(scanTemplate(join(ROOT, PKG), { include: [] }), {
  template: 'tracy-saas',
  platform: 'emdash',
  version: '1.4.19',
  now: new Date('2026-12-04T00:00:00Z')
})
c.eq('S1 role scan: items VARS-1 would hold', roleScanBlockers(report).length, 0)
c.check(
  'S1 the template reads the heading, focus ring, input, pill and font roles',
  [
    '--ds-c-heading',
    '--ds-c-focus-ring',
    '--ds-input-radius',
    '--ds-pill-radius',
    '--ds-font-display',
    '--ds-font-body'
  ].every((n) => report.declared.includes(n))
)
const tokens = text(`${PKG}/src/styles/tokens.css`)
c.check(
  'S1 the dark terminal panels read the ink roles, and with no system worn fall back to exactly their own colours',
  (tokens.match(/--k-panel(?:-border|-text|-accent)?: [^;]*--ds-c-(?:ink|on-ink|accent-on-ink)/g) ?? [])
    .length === 12 && !/ds-keep: [^*]*(?:always-dark|terminal and code panels)/.test(tokens)
)
c.check(
  'S1 every role the page has no place for (soft border, disabled, status) is declared not used with a reason',
  ['--ds-c-border-soft', '--ds-c-disabled-bg', '--ds-c-success', '--ds-c-danger'].every((n) =>
    new RegExp(`ds-not-used:[^*]*${n}[^*]* [\u2014-] [^*]*\\S \\*/`).test(tokens)
  )
)
c.check(
  'S1 the buttons of the hero and the call to action are centred in their row, so no band stretches them into a pill (CLIP-1)',
  /\.hero-actions \{[^}]*align-items: center/.test(text(`${PKG}/src/components/sections/Hero.astro`)) &&
    /\.cta-actions \{[^}]*align-items: center/.test(text(`${PKG}/src/components/sections/Cta.astro`))
)

// S2: demo text. Every field the rules of personalize.json reach is written anew; the one kept is named.
const { defaultEntries, coverageOf, isRewritten, stringsIn } = await load(
  'apps/tracy-web/src/lib/template-customization-question-readiness/readers/emdash-personalize-coverage.js'
)
const seed = json(`${PKG}/seed/seed.json`)
const personalize = json(`${PKG}/seed/personalize.json`)
const covered = coverageOf(personalize)
const words = (s) =>
  s
    .replace(/\{[^}]*\}/g, ' ')
    .split(/\s+/)
    .filter((w) => /\p{L}/u.test(w)).length
const isSentence = (s) => words(s) >= 8 || (words(s) >= 5 && /[.!?]$/.test(s))
const isDemoText = (s) => s.length >= 15 && /\s/.test(s) && !/^(https?:|mailto:|tel:|\/)/.test(s)
const left = []
for (const { collection, slug, data } of defaultEntries(seed)) {
  if (String(slug).startsWith('kit-')) continue
  for (const [field, value] of Object.entries(data)) {
    if (/(^|_)(url|href|slug|image|images|template|id|key)$/.test(field)) continue
    if (collection === 'site' && field === 'title') continue
    const kinds = covered(collection, slug, field)
    if (isRewritten(kinds)) continue
    // a field `labels` translates is an interface word unless it reads as a sentence
    const strings = stringsIn(value).map((s) => s.trim())
    if (strings.some(kinds.includes('labels') ? isSentence : isDemoText))
      left.push(`${collection}/${slug}.${field}`)
  }
}
c.eq(
  'S2 demo text no rule writes, besides the kept one',
  left.filter((id) => !(personalize.keptText ?? []).includes(id)).join(','),
  ''
)
c.eq('S2 the byline kept on purpose', (personalize.keptText ?? []).join(','), 'posts/first-helixql.author')
c.eq(
  'S2 demoCompanyNames',
  (personalize.demoCompanyNames ?? []).join('|'),
  'Helix Labs, Inc.|Helix Labs|HELIX|Helix|Kinetic'
)
c.check(
  'S2 every demo name has a replace rule',
  personalize.demoCompanyNames.every((n) => personalize.replace.some((r) => r.find === n))
)
c.check(
  'S2 the legal pages keep their text and are named by a rewrite rule of their body field',
  personalize.rewrite.some(
    (r) =>
      r.collection === 'pages' &&
      r.keep === true &&
      r.body === 'body' &&
      r.slugs?.includes('privacy-policy') &&
      r.slugs?.includes('terms-of-service')
  )
)
c.check(
  'S2 the posts are rewritten through their body field',
  personalize.rewrite.some((r) => r.collection === 'posts' && r.body === 'body')
)

// S3: LANG-2. The breadcrumb words of the inner page head come from the interface words.
const head = text(`${PKG}/src/views/partials/PageHead.astro`)
c.check(
  'S3 no English word in the markup',
  !/>\s*Home\s*</.test(head) && !/aria-label="Breadcrumb"/.test(head)
)
c.check(
  'S3 the words are read from ui(locale).w',
  /ui\(locale\)\.w/.test(head) && /w\.home/.test(head) && /w\.breadcrumb/.test(head)
)

// S3b: the routing audit. A framed page has one h1 (the page head's), and the audit's crawl may reach every page of the site.
c.check(
  'S3b the masthead band inside the framed column is an h2, outside it the h1',
  /const Title = narrow \? 'h2' : 'h1'/.test(text(`${PKG}/src/components/sections/PageMasthead.astro`)) &&
    /<Title class="pm-title"/.test(text(`${PKG}/src/components/sections/PageMasthead.astro`))
)
c.eq(
  'S3b audit.maxPages lets the crawl exhaust its queue (240 posts)',
  json(`${PKG}/template.config.json`).audit.maxPages,
  1000
)

// S3c: the owner's decisions of 2026-12-04.
const model = text(`${PKG}/seed/site-model.json`)
const seedText = text(`${PKG}/seed/seed.json`)
c.eq(
  'S3c site-model.json: link fields that are #',
  [...model.matchAll(/"[A-Za-z0-9_]*(?:url|href|link)"\s*:\s*"#"/gi)].length,
  0
)
c.eq('S3c seed.json: # left only on the 11 menu group headers', [...seedText.matchAll(/"#"/g)].length, 11)
c.check(
  'S3c the hero, call-to-action and header buttons lead to the Contact page',
  /"cta1_link": "\/company\/contact"/.test(model) &&
    /"signin_link": "\/company\/contact"/.test(model) &&
    /"btn1_link": "\/company\/contact"/.test(model)
)
const slotContract = json('packages/design/tracy-ds-slot/templates/emdash-tracy-saas.json')
c.check(
  'S3c small labels read --k-label-font, which the slot writes (fontVars.label); code reads --ds-font-mono',
  slotContract.fontVars?.label?.[0] === '--k-label-font' &&
    /--k-label-font: var\(--font-mono\)/.test(tokens) &&
    !/font-family: var\(--font-mono\)/.test(text(`${PKG}/src/styles/global.css`)) &&
    /font-family: var\(--ds-font-mono, var\(--font-mono\)\)/.test(
      text(`${PKG}/src/components/blog/CodeBlock.astro`)
    )
)
c.check(
  'S3c content-rules.md records the three decisions of 2026-12-04 and names no person',
  /## Owner decisions of 2026-12-04/.test(text(`${PKG}/docs/content-rules.md`)) &&
    !/owner decisions of 2026-12-04[\s\S]*(Lee|Akemi|Hano)/i.test(
      text(`${PKG}/docs/content-rules.md`).split('## Language')[0]
    )
)

// S3d: the visual findings of the first full-scope run, each fixed at its cause or recorded with its reason.
const contract = json(`${PKG}/qa.contract.json`)
const pageOf = (id) => contract.pages.find((p) => p.id === id)
c.eq('S3d contract revision', contract.revision, 14)
c.check(
  'S3f the brand mark decision of 2026-12-05 is in content-rules.md (no person named) and in the contract as an exception that cites it',
  /## Owner decisions of 2026-12-05/.test(text(`${PKG}/docs/content-rules.md`)) &&
    contract.design.exceptions.some(
      (e) => e.kind === 'owner-decision:brand-mark' && /Owner decisions of 2026-12-05/.test(e.decision)
    )
)
c.check(
  'S3g the phone mock-up decision of 2026-12-05 is in content-rules.md and in the contract, and no mock-up scrolls sideways on a phone',
  /owner-decision:phone-mockups/.test(text(`${PKG}/docs/content-rules.md`)) &&
    contract.design.exceptions.some(
      (e) => e.kind === 'owner-decision:phone-mockups' && /Owner decisions of 2026-12-05/.test(e.decision)
    ) &&
    !/min-width:\s*5\d0px/.test(text(`${PKG}/src/components/sections/Hero.astro`)) &&
    !/min-width:\s*5\d0px/.test(text(`${PKG}/src/components/sections/KineticqlSplit.astro`)) &&
    !/min-width:\s*5\d0px/.test(text(`${PKG}/src/components/sections/Bento.astro`))
)
c.check(
  'S3h the nine accepted pixel differences are one owner decision of 2026-12-05 in content-rules.md and in the contract',
  /owner-decision:pixel-differences/.test(text(`${PKG}/docs/content-rules.md`)) &&
    /Nine differences from the source/.test(text(`${PKG}/docs/content-rules.md`)) &&
    contract.design.exceptions.some(
      (e) => e.kind === 'owner-decision:pixel-differences' && /Owner decisions of 2026-12-05/.test(e.decision)
    )
)
c.check(
  'S3j the three font families are committed local files and the build never fetches a font',
  /fontProviders\.local\(\)/.test(text(`${PKG}/astro.config.mjs`)) &&
    !/fontProviders\.google/.test(text(`${PKG}/astro.config.mjs`).replace(/^\s*\/\/.*$/gm, '')) &&
    json(`${PKG}/src/fonts.json`).every((f) => f.provider === 'local') &&
    existsSync(join(ROOT, `${PKG}/src/fonts/space-grotesk-latin.woff2`)) &&
    existsSync(join(ROOT, `${PKG}/src/fonts/OFL.txt`))
)
c.check(
  'S3k below 768 the landing tall card drops its trend line and the three-card set stacks; the font notice is read from the font files',
  /@media \(max-width: 767px\) \{\s*\.bento-grid\.is-two \{[^}]*\}\s*\.is-two \.is-tall \{[^}]*\}\s*\.tile\.no-media \.tile-spark \{\s*display: none;/.test(
    text(`${PKG}/src/components/sections/Bento.astro`)
  ) &&
    existsSync(join(ROOT, `${PKG}/tools/font-notices.mjs`)) &&
    /Copyright 2019 IBM Corp\. All rights reserved\./.test(text(`${PKG}/src/fonts/OFL.txt`))
)
c.check(
  "S3l the font notice keeps IBM's own notice line; the owner-decision exceptions are anchored to exact elements; the page-gate sibling check skips in a closed pack",
  text(`${PKG}/src/fonts/OFL.txt`).includes(
    'Copyright \u00a9 2017 IBM Corp. with Reserved Font Name "Plex"'
  ) &&
    contract.design.exceptions
      .filter((e) => e.kind.startsWith('owner-decision:'))
      .every((e) => e.match.startsWith('^') && e.match.endsWith('$')) &&
    /t\.skip\(/.test(text(`${PKG}/tests/page-gate.test.mjs`))
)
c.check(
  'S3m the EmDash admin font is a committed local file (emdash fonts: false), and the release step writes the role scan into the release',
  /\bfonts:\s*false\b/.test(text(`${PKG}/astro.config.mjs`)) &&
    json(`${PKG}/src/fonts-admin.json`).every(
      (f) => f.provider === 'local' && f.cssVariable === '--font-emdash'
    ) &&
    existsSync(join(ROOT, `${PKG}/src/fonts/noto-sans-latin.woff2`)) &&
    /await roleScanFor\(artifact, out, product, version\)/.test(text(`${PKG}/tools/release.mjs`)) &&
    /const sums = \[[^\]]*ROLE_SCAN_FILE\s*\]/.test(text(`${PKG}/tools/release.mjs`))
)
c.check(
  'S3i a head-only page does not stop <main> from growing, and the one-column timeline steps start at the page margin',
  !/#main:has\(> \.mast\.last\)[^}]*flex:\s*none/.test(text(`${PKG}/src/components/blog/Masthead.astro`)) &&
    /\.step\s*\{\s*padding-inline:\s*0;/.test(text(`${PKG}/src/components/sections/IncidentTimeline.astro`))
)
c.check(
  'S3d the HelixQL page carries its picture: media file, media-map target, page image field and the view that draws it',
  existsSync(join(ROOT, `${PKG}/seed/media/kinetic/article-kineticql-hero.png`)) &&
    json(`${PKG}/seed/media-map.json`).items.some((i) =>
      i.targets?.some((x) => x.collection === 'pages' && x.slug === 'helixql' && x.path === 'image')
    ) &&
    json(`${PKG}/seed/seed.json`)
      .collections.find((x) => x.slug === 'pages')
      .fields.some((f) => f.slug === 'image') &&
    /page\.image/.test(text(`${PKG}/src/components/blog/StaticPage.astro`))
)
c.check(
  'S3d a bar call to action after a ruled band keeps its top space (no doubled seam)',
  /:global\(\.fi--band\) \+ \.cta--bar\.is-narrow \{\s*padding-top: 40px/.test(
    text(`${PKG}/src/components/sections/Cta.astro`)
  )
)
c.check(
  'S3d the muted text of Blueprint light and Signal dark reads at least 3.6:1 (the Terminal light direction has 3.63)',
  /--k-muted: var\(--ds-c-muted, #78808e\)/.test(tokens) &&
    /--k-muted: var\(--ds-c-muted, #67738b\)/.test(tokens)
)
c.eq(
  'S3d bright-border exceptions that cite a decision',
  contract.design.exceptions.filter((x) => x.kind === 'scan:bright-border' && x.decision && x.reason).length,
  5
)
c.check(
  'S3d the chrome pairs the source does not recolour are left out on the Blueprint and Signal homes only',
  !pageOf('home-blueprint').parity.includes('footer') &&
    !pageOf('home-signal').parity.includes('navLink') &&
    pageOf('home').parity.includes('footer') &&
    pageOf('features').parity.includes('footer') &&
    pageOf('home-blueprint').parity.includes('h1') &&
    pageOf('home-signal').parity.includes('heroCta')
)
c.check(
  'S3d the two header parity pairs hold no :visible (the visual tool refuses it): they are measured where the element renders',
  !JSON.stringify(contract.design.parity.selectors).includes(':visible')
)
c.check(
  'S3d the Integrations marks are declared icons (images placeholders) with their reason in docs/content-rules.md',
  pageOf('integrations').images === 'placeholders' &&
    /Accepted source features of 2026-12-04/.test(text(`${PKG}/docs/content-rules.md`))
)

c.check(
  'S3d the list lede line height is within 0.5px of every list source (26.35, 26.996, 27.2px at 17px)',
  /\.size-list \.sub \{\s*line-height: 1\.575;/.test(text(`${PKG}/src/components/blog/Masthead.astro`))
)

// S3e: the documentation and template findings.
const blog = text(`${PKG}/src/views/Blog.astro`)
c.check(
  'S3e the featured blog card stacks from 991px (the source breakpoint), not only from 767px',
  /@media \(max-width: 991px\) \{[^@]*\.feat-card \{\s*flex-direction: column/.test(blog)
)
c.check(
  'S3e the three-column intro band in the article column has a smaller title at 860px and below',
  /@media \(max-width: 860px\) \{\s*\.fi--3\.is-narrow \.fi-title/.test(
    text(`${PKG}/src/components/sections/FeaturesIntro.astro`)
  )
)
c.check(
  'S3e the HelixQL page carries category, byline and date, and StaticPage draws them',
  ['category', 'author', 'author_role', 'date'].every((f) =>
    json(`${PKG}/seed/seed.json`)
      .collections.find((x) => x.slug === 'pages')
      .fields.some((x) => x.slug === f)
  ) && /by-meta/.test(text(`${PKG}/src/components/blog/StaticPage.astro`))
)
c.check(
  'S3e the article quote is 20px from 621px up, as the source sets it',
  /font-size: 20px;\s*line-height: 1\.45/.test(text(`${PKG}/src/components/blog/Prose.astro`))
)
c.check(
  "S3e the Integrations columns are equal and the code mark is the source's </>",
  /repeat\(3, minmax\(0, 1fr\)\)/.test(text(`${PKG}/src/components/sections/Clients.astro`)) &&
    /code: 'code-xml'/.test(text(`${PKG}/src/components/Icon.astro`))
)
c.check(
  'S3e the legal pages name the demo company, not ja_helix',
  !/ja_helix/.test(text(`${PKG}/seed/seed.json`)) && !/ja_helix/.test(text(`${PKG}/seed/site-model.json`))
)
c.check(
  'S3e the install guide names the admin account, the owner variable and the SMTP command (docs test)',
  nodeTest(['tests/docs-tools.test.mjs'], { cwd: join(ROOT, PKG) }).status === 0
)

// S4: the version, wherever the release chain and its gates read it.
// The case is of 1.4.19; the package has moved on to 1.4.20 (the kit-ready release), so the four places must agree with one another.
const version = json(`${PKG}/package.json`).version
c.check(
  'S4 package.json version is 1.4.19 or a later 1.4.x of this line',
  /^1\.4\.(19|[2-9]\d)$/.test(version)
)
c.eq('S4 template.config.json version', json(`${PKG}/template.config.json`).version, version)
c.eq(
  'S4 docs/generated/inventory.json template.version',
  json(`${PKG}/docs/generated/inventory.json`).template?.version,
  version
)
c.check('S4 Dockerfile label', text(`${PKG}/Dockerfile`).includes(`io.tracy.template.version="${version}"`))

// S5: the repo side of the version.
const measure = json(`${PKG}/contracts/1.4.19/design-system-measurement.json`)
c.eq('S5 measurement version', measure.version, '1.4.19')
c.eq('S5 measurement template', measure.template, 'tracy-saas')
c.check(
  'S5 contracts/1.4.18 stays',
  existsSync(join(ROOT, `${PKG}/contracts/1.4.18/design-system-measurement.json`))
)
c.check(
  'S5 a template-profiles row names 1.4.19',
  Boolean(json('apps/tracy-web/src/lib/template-profiles.json').releases['tracy-saas/emdash-0.x']['1.4.19'])
)
c.eq(
  'S5 maxVersion of the slot contract',
  json('packages/design/tracy-ds-slot/templates/emdash-tracy-saas.json').maxVersion['tracy-saas/emdash-0.x'],
  version
)

// S6: the two readers of the customize check name the body field a rule rewrites, whatever its name.
const shared = nodeTest([
  'apps/tracy-web/test/emdash-personalize-coverage.test.mjs',
  'packages/design/tracy-ds-slot/test/font-label.test.mjs'
])
if (Array.isArray(shared.passed)) c.tapClean('S6 coverage and HIDDEN-1 tests', shared)
else c.check('S6 the tests ran', false, shared.output)

// S7: the package's own tests of the personalize map and the role reads still pass.
const own = nodeTest(
  ['tests/personalize-gate.test.mjs', 'tests/ds-slot.test.mjs', 'tests/theme-preference.test.mjs'],
  {
    cwd: join(ROOT, PKG)
  }
)
if (Array.isArray(own.passed)) c.tapClean('S7 package tests', own)
else c.check('S7 the package tests ran', false, own.output)

c.done()
