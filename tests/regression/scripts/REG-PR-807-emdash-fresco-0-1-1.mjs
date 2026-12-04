/**
 * REG-PR-<PR>-emdash-fresco-0-1-1: JA Fresco EmDash 0.1.1 carries the cross-spawn 7.1.0 fix, the white ring of the round
 * offer badge (D43) and the "Tags in:" heading (D44), and has its repo side (contracts/0.1.1, road rows). One `ok -`/`not ok -`
 * line per `expect` of the case. No database, no stand, no network.
 */
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { run, checks, nodeTest, ROOT } from './lib.mjs'

const PKG = 'packages/cms/tracy-emdash-theme-fresco'
const c = checks()
const text = (rel) => readFileSync(join(ROOT, rel), 'utf8')
const json = (rel) => JSON.parse(text(rel))

// S1: D43. The ring of the two round badges is the source's white and no longer follows the badge ink.
const css = text(`${PKG}/src/styles/blocks/happyhours.css`)
const ringRules = css.split('\n').filter((l) => /\.fr-hh\.hh-[12] \.fr-hh-badge-text \{.*border: 2px/.test(l))
c.eq('S1 the round badge rules (style 1 and 2)', ringRules.length, 2)
c.eq('S1 both rings are 2px solid #fff', ringRules.filter((l) => /border: 2px solid #fff;/.test(l)).length, 2)
c.eq(
  'S1 no ring follows --color-accent-on',
  ringRules.filter((l) => /border: [^;]*accent-on/.test(l)).length,
  0
)
c.eq(
  'S1 the ring white is marked ds-keep with a reason',
  ringRules.filter((l) => /ds-keep: \S/.test(l)).length,
  2
)
c.check(
  'S1 the badge text keeps the dark ink of D13',
  /\.fr-hh-badge \{[^}]*color: var\(--color-accent-on\)/.test(css)
)

// S2: D44. The tags heading reads "Tags in:" in the seed, the site model, the ingest default and the content map.
const labels = (value, found = []) => {
  if (Array.isArray(value)) for (const v of value) labels(v, found)
  else if (value && typeof value === 'object')
    for (const [k, v] of Object.entries(value))
      if (k === 'tags_label' && typeof v === 'string') found.push(v)
      else labels(v, found)
  return found
}
for (const f of ['seed/seed.json', 'seed/site-model.json'])
  c.eq(`S2 ${f}: every tags_label`, labels(json(`${PKG}/${f}`)).join('|'), 'Tags in:')
c.check(
  'S2 ingest/shape-model.mjs default',
  /tags_label: 'Tags in:'/.test(text(`${PKG}/ingest/shape-model.mjs`))
)
const map = json(`${PKG}/contracts/0.1.1/content-map.json`)
c.eq(
  'S2 content map sample of chrome.chrome.tags_label',
  map.slots.find((s) => s.key === 'chrome.chrome.tags_label')?.sample,
  'Tags in:'
)
c.check(
  'S2 DECISIONS D43 and D44 say the port now matches the source',
  /^\| D43 \|.*now matches the source/m.test(text(`${PKG}/DECISIONS.md`)) &&
    /^\| D44 \|.*now matches the source/m.test(text(`${PKG}/DECISIONS.md`))
)

// S3: the version, wherever the release chain and its gates read it.
const pkg = json(`${PKG}/package.json`)
const art = json(`${PKG}/artifact.json`)
c.eq('S3 package.json version', pkg.version, '0.1.1')
c.eq('S3 template.config.json version', json(`${PKG}/template.config.json`).version, '0.1.1')
c.eq('S3 artifact.json version', art.version, '0.1.1')
c.eq('S3 artifact.json package.version', art.package?.version, '0.1.1')
c.eq(
  'S3 docs/generated/inventory.json template.version',
  json(`${PKG}/docs/generated/inventory.json`).template?.version,
  '0.1.1'
)
c.check('S3 Dockerfile label', /io\.tracy\.template\.version="0\.1\.1"/.test(text(`${PKG}/Dockerfile`)))

// S4: cross-spawn. Nothing below 7.1.0 is locked and the override stays.
const lock = text(`${PKG}/pnpm-lock.yaml`)
c.eq(
  'S4 locked cross-spawn versions',
  [...new Set([...lock.matchAll(/^ {2}cross-spawn@(\d[^:\s]*):/gm)].map((m) => m[1]))].join(','),
  '7.1.0'
)
c.check(
  'S4 workspace override',
  /"cross-spawn@>=7\.0\.0 <7\.1\.0": 7\.1\.0/.test(text(`${PKG}/pnpm-workspace.yaml`))
)

// S5: contracts/0.1.1 is the contract of this version and agrees with the files that name it.
const dir = `${PKG}/contracts/0.1.1`
c.eq('S5 content-map version', map.version, '0.1.1')
const cov = json(`${dir}/content-coverage.json`)
c.eq('S5 content-coverage id', cov.contract?.id, 'tracy-fresco/emdash-0.x/0.1.1')
c.eq(
  'S5 content-coverage names the map by its sha256',
  cov.contract?.contentMapSha256,
  createHash('sha256')
    .update(readFileSync(join(ROOT, `${dir}/content-map.json`)))
    .digest('hex')
)
c.eq('S5 holes without a written reason', (cov.holes ?? []).filter((h) => !h.accepted && !h.reason).length, 0)
c.eq('S5 design-system-measurement version', json(`${dir}/design-system-measurement.json`).version, '0.1.1')
const gen = run('node', [
  'packages/cms/tracy-quickstart-tools/content-coverage/emdash-content-map.mjs',
  '--theme',
  PKG,
  '--check'
])
c.eq('S5 the committed map is what the theme files generate (exit code)', gen.status, 0)
c.check(
  'S5 contracts/0.1.0 is untouched (0.1.0 stays published)',
  existsSync(join(ROOT, `${PKG}/contracts/0.1.0/template-kit.json`))
)

// S7: the kit's limits and the findings of the kit capture are fixed in the package.
const limits = json(`${PKG}/seed/slot-limits.json`).limits
c.eq(
  'S7 slot-limits: declarations without a reason',
  limits.filter((l) => !String(l.from ?? '').trim()).length,
  0
)
c.eq(
  'S7 slot-limits: declarations that are neither nonVisual nor a number',
  limits.filter((l) => l.nonVisual !== true && !Number.isInteger(l.maxCharacters)).length,
  0
)
const bySlot = new Map(map.slots.map((s) => [s.key, s]))
c.eq(
  'S7 About description limit (demo 421 characters)',
  bySlot.get('features_intro.about-intro.desc')?.maxCharacters,
  424
)
c.eq(
  'S7 testimonial quote limit (longest demo 166)',
  bySlot.get('testimonials.home-testimonials.items[1].desc')?.maxCharacters,
  169
)
c.eq(
  'S7 an unprinted menu field is nonVisual',
  bySlot.get('menu.home-desserts.items[2].description')?.nonVisual,
  true
)
const about = text(`${PKG}/src/components/blocks/FeaturesAbout.astro`)
c.check('S7 a card title is a link only with a link', /\{it\.link && live\(it\.link\) \?/.test(about))
const mast = text(`${PKG}/src/components/blocks/Masthead.astro`)
c.check(
  'S7 Masthead prints the title with the stamp it is given',
  /titleStamp/.test(mast) && /<h1 class="fr-masthead-title" \{\.\.\.titleStamp\}>/.test(mast)
)
for (const v of ['About', 'Chiefs'])
  c.check(
    `S7 ${v} prints its page title in the masthead`,
    /<Masthead entry=\{masthead\} title=\{page\.title \?\? masthead\?\.title\} titleStamp=\{\$page\('title'\)\} describe \/>/.test(
      text(`${PKG}/src/views/${v}.astro`)
    )
  )

// S9: the kit of 0.1.1 adds no error beyond the 0.1.0 approved set, is complete, has its 12 gaps accepted (D61) and is approved by hano-xbt.
const kit = json(`${PKG}/contracts/0.1.1/template-kit.json`)
const kit0 = json(`${PKG}/contracts/0.1.0/template-kit.json`)
const norm = (f) => String(f).replace(/blocks\[[^\]]*\]/, 'B')
const approved = new Set(kit0.errors.map((e) => norm(e.field)))
c.eq('S9 kit names the contract of this version', kit.contract, 'tracy-fresco/emdash-0.x/0.1.1')
c.eq(
  'S9 kit errors outside the approved 0.1.0 set',
  kit.errors
    .filter((e) => !approved.has(norm(e.field)))
    .map((e) => e.field)
    .join(', '),
  ''
)
c.check('S9 kit has no more errors than the approved kit', kit.errors.length <= kit0.errors.length)
c.eq('S9 kit coverage gate failures', kit.coverage?.failures?.length, 0)
c.eq(
  'S9 kit self-check counters that are not 0',
  Object.entries(kit.checks ?? {}).filter(([, n]) => n !== 0).length,
  0
)
c.eq('S9 every kit page has a look', kit.pages.filter((p) => !p.look).length, 0)
c.eq('S9 the approval is by hano-xbt', kit.approval?.by, 'hano-xbt')
c.eq('S9 the approval is on the image set the kit lists', kit.approval?.imagesSha256, kit.imagesSha256)
c.eq(
  'S9 template gaps not accepted by hano-xbt with a reason',
  (kit.templateGaps ?? []).filter(
    (g) => g.accepted?.by !== 'hano-xbt' || !String(g.accepted?.reason ?? '').trim()
  ).length,
  0
)
c.eq(
  'S9 the sparse-row gaps (12, D61)',
  (kit.templateGaps ?? []).filter((g) => g.kind === 'sparse-row-left-packed').length,
  12
)
c.check(
  'S9 the 0.1.0 approval stays on the 0.1.0 images',
  kit0.approval?.by === 'hano-xbt' && kit0.approval?.imagesSha256 === kit0.imagesSha256
)

// S10: the findings of the independent review (D62): the tools the guidance names exist, and the audit is seeded with every route.
for (const f of [
  'tools/forms-check.mjs',
  'tools/audit-site.mjs',
  'tests/audit-site.test.mjs',
  'tests/docs-tools.test.mjs'
])
  c.check(`S10 ${f} is in the package`, existsSync(join(ROOT, PKG, f)))
c.check(
  'S10 the contact form check covers the confirmation, Submissions and Mailpit',
  /confirmation message is shown/.test(text(`${PKG}/tools/forms-check.mjs`)) &&
    /listed in admin/.test(text(`${PKG}/tools/forms-check.mjs`)) &&
    /Mailpit/.test(text(`${PKG}/tools/forms-check.mjs`))
)
c.eq('S10 audit.extraRoots', json(`${PKG}/template.config.json`).audit?.extraRoots?.join(','), '/search')
const t10 = nodeTest(['tests/audit-site.test.mjs', 'tests/docs-tools.test.mjs'], { cwd: join(ROOT, PKG) })
if (Array.isArray(t10.passed)) c.tapClean('S10 audit-site and docs-tools tests', t10)
else c.check('S10 the package tests ran', false, t10.output)
c.check(
  'S10 the shipped guidance no longer says an empty destination folder',
  !/an empty destination folder/.test(text(`${PKG}/docs/install.md`))
)

// S6: the repo side of a new EmDash version.
const slot = json('packages/design/tracy-ds-slot/templates/emdash-tracy-fresco.json')
c.eq('S6 ds-slot maxVersion', slot.maxVersion?.['tracy-fresco/emdash-0.x'], '0.1.1')
const rows = json('apps/tracy-web/src/lib/template-profiles.json')
c.eq(
  'S6 template-profiles row 0.1.1 logos',
  JSON.stringify(Object.keys(rows.releases['tracy-fresco/emdash-0.x'] ?? {})),
  JSON.stringify(['0.1.0', '0.1.1'])
)
c.check(
  'S6 EMDASH_CONTRACTS names tracy-fresco 0.1.1',
  /\['tracy-fresco', '0\.1\.1'\]/.test(text('apps/tracy-web/test/template-readiness-kit-modules.test.mjs'))
)
c.done()
