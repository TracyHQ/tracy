/**
 * REG-PR-<PR>-emdash-fresco-0-1-1: JA Fresco EmDash 0.1.1 carries the cross-spawn 7.1.0 fix, the white ring of the round
 * offer badge (D43) and the "Tags in:" heading (D44), and has its repo side (contracts/0.1.1, road rows). One `ok -`/`not ok -`
 * line per `expect` of the case. No database, no stand, no network.
 */
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { run, checks, ROOT } from './lib.mjs'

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
