/**
 * REG-PR-787-emdash-nova-dev-road: the four things the dev Road found in JA Nova EmDash 0.1.0 that the local pre-check let through. One
 * `ok -`/`not ok -` line per `expect` of the case: S1 the package's own pins (the Dockerfile copies patches/ before the install, no
 * scanned file asks Google Fonts for a family the package does not ship), S2 the Road's own code judges the committed kit as
 * approved and the coverage file with no failing label rule, S3 the markup and styles that keep the label rule R8 at 0,
 * S4 the kit and coverage numbers the Road reads.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { checks, nodeTest, ROOT } from './lib.mjs'

const PKG = 'packages/cms/tracy-emdash-theme-nova'
const c = checks()
const text = (rel) => readFileSync(join(ROOT, rel), 'utf8')
const json = (rel) => JSON.parse(text(rel))

// S1: the package's pins.
const t = nodeTest(['tests/road-guards.test.mjs'], { cwd: join(ROOT, PKG) })
if (Array.isArray(t.passed)) c.tapClean('S1 road-guards tests', t)
else c.check('S1 the package has tests/road-guards.test.mjs', false, t.output)
for (const name of Array.isArray(t.passed)
  ? [
      'every patch the workspace names exists and is copied before the install',
      'no file the Road scans asks Google Fonts for a family the package does not ship'
    ]
  : [])
  c.passes('S1', t, name)

// S2: the Road's own code on the committed files.
const r = nodeTest(['test/emdash-nova-road.test.mjs'], { cwd: join(ROOT, 'apps/tracy-web') })
if (Array.isArray(r.passed)) c.tapClean('S2 emdash-nova-road tests', r)
else c.check('S2 apps/tracy-web has test/emdash-nova-road.test.mjs', false, r.output)
for (const name of Array.isArray(r.passed)
  ? [
      'the JA Nova kit passes the Template kit road step as approved',
      'the JA Nova kit explains each self-check failure it keeps with a reason',
      'the JA Nova coverage file holds no hole and fails no label rule'
    ]
  : [])
  c.passes('S2', r, name)

// S3: what keeps R8 at 0 in the markup and the styles.
const header = text(`${PKG}/src/components/site/Header.astro`)
c.check(
  'S3 header: a linked menu item prints its words in the link, not in a span inside it',
  !/<a href=\{own\(item\.url\)\}[^>]*>\s*<span>\{item\.label\}<\/span>/.test(header)
)
const posts = text(`${PKG}/src/styles/pages/posts.css`)
c.check(
  'S3 posts.css: the label and value of a project foot are as wide as their words',
  /\.nv-foot h5, \.nv-foot p \{ width: fit-content; \}/.test(posts)
)
const pages = text(`${PKG}/src/styles/pages/pages.css`)
c.check(
  'S3 pages.css: the search page heading is lifted off the first label line',
  /\.nv-finder > h1\.sr-only \{ top: -3rem; \}/.test(pages)
)

// S4: the numbers the Road reads.
const kit = json(`${PKG}/contracts/0.1.0/template-kit.json`)
c.eq('S4 kit: linksWithoutLabel', kit.checks?.linksWithoutLabel, 0)
c.eq('S4 kit: errors of kind link-label', (kit.errors ?? []).filter((e) => e.kind === 'link-label').length, 0)
c.eq('S4 kit: approval by', kit.approval?.by, 'hano-xbt')
c.eq('S4 kit: approval is on the image set the kit lists', kit.approval?.imagesSha256, kit.imagesSha256)
const cov = json(`${PKG}/contracts/0.1.0/content-coverage.json`)
c.eq('S4 coverage: R8 count', cov.labelRules?.rules?.R8?.count, 0)
c.done()
