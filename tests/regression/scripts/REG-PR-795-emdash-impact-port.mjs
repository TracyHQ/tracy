/**
 * REG-PR-795-emdash-impact-port: JA Impact ported to an EmDash template (tracy-impact 0.1.0). One `ok -`/`not ok -` line per `expect` of
 * the case: S1 the package's own pins (the Dockerfile copies patches/ before the install, no scanned file asks Google Fonts for a
 * family the package does not ship), S2 the Road's own code judges the committed kit as approved and the coverage file with no
 * failing label rule, S3 the markup that keeps the Road's reading clean (tap-to-call footer phone, the field stamp of the
 * "Get a quote" links, the pager addresses), S4 the kit and coverage numbers the Road reads.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { checks, nodeTest, ROOT } from './lib.mjs'

const PKG = 'packages/cms/tracy-emdash-theme-impact'
const c = checks()
const text = (rel) => readFileSync(join(ROOT, rel), 'utf8')
const json = (rel) => JSON.parse(text(rel))

// S1: the package's pins.
const t = nodeTest(['tests/road-guards.test.mjs', 'tests/dockerfile-patches.test.mjs'], {
  cwd: join(ROOT, PKG)
})
if (Array.isArray(t.passed)) c.tapClean('S1 package guard tests', t)
else c.check('S1 the package has tests/road-guards.test.mjs', false, t.output)
for (const name of Array.isArray(t.passed)
  ? [
      'every patch the workspace names exists and is copied before the install',
      'no file the Road scans asks Google Fonts for a family the package does not ship'
    ]
  : [])
  c.passes('S1', t, name)

// S2: the Road's own code on the committed files.
const r = nodeTest(['test/emdash-impact-road.test.mjs'], { cwd: join(ROOT, 'apps/tracy-web') })
if (Array.isArray(r.passed)) c.tapClean('S2 emdash-impact-road tests', r)
else c.check('S2 apps/tracy-web has test/emdash-impact-road.test.mjs', false, r.output)
for (const name of Array.isArray(r.passed)
  ? [
      'the JA Impact kit passes the Template kit road step as approved',
      'the JA Impact kit explains each self-check failure it keeps with a reason',
      'the JA Impact coverage file holds no hole and fails no label rule'
    ]
  : [])
  c.passes('S2', r, name)

// S3: the markup the Road's reading depends on.
const footer = text(`${PKG}/src/components/site/Footer.astro`)
c.check(
  'S3 footer: a typed phone number is a tap-to-call link',
  /phoneLink/.test(footer) && /tel:/.test(footer)
)
const cta = text(`${PKG}/src/components/blocks/CtaCard.astro`)
c.check(
  'S3 CtaCard: the link prints its words under the field stamp of cta_link_title',
  /\$s\('cta_link_title'\)/.test(cta)
)
const pager = text(`${PKG}/src/components/site/Pagination.astro`)
c.check('S3 pager: pages are addressed with ?start=<offset> as the source', /\?start=/.test(pager))

// S4: the numbers the Road reads.
const kit = json(`${PKG}/contracts/0.1.0/template-kit.json`)
c.eq('S4 kit: linksWithoutLabel', kit.checks?.linksWithoutLabel, 0)
c.eq('S4 kit: errors of kind link-label', (kit.errors ?? []).filter((e) => e.kind === 'link-label').length, 0)
c.eq('S4 kit: approval by', kit.approval?.by, 'hano-xbt')
c.eq('S4 kit: approval is on the image set the kit lists', kit.approval?.imagesSha256, kit.imagesSha256)
const cov = json(`${PKG}/contracts/0.1.0/content-coverage.json`)
c.eq('S4 coverage: holes without an acceptance', (cov.holes ?? []).filter((h) => !h.accepted).length, 0)
c.eq('S4 coverage: R8 count', cov.labelRules?.rules?.R8?.count, 0)
c.done()
