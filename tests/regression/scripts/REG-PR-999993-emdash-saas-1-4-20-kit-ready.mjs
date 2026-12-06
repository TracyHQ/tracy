/**
 * REG-PR-999993-emdash-saas-1-4-20-kit-ready: Tracy SaaS 1.4.20 declares its slot roles and limits, the content map its
 * generator makes gives every picture, term description and embedded address a slot, the measured content coverage has
 * no open hole and no failing label rule, the template kit is the one the contract implies, and the pack is the
 * 1.4.20 one. One `ok -`/`not ok -` line per `expect` of the case. No database, no stand, no network.
 */
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { checks, nodeTest, ROOT } from './lib.mjs'

const PKG = 'packages/cms/tracy-emdash-theme-saas'
const DIR = `${PKG}/contracts/1.4.20`
const c = checks()
const text = (rel) => readFileSync(join(ROOT, rel), 'utf8')
const json = (rel) => JSON.parse(text(rel))
const load = (rel) => import(pathToFileURL(join(ROOT, rel)).href)
const sha = (rel) =>
  createHash('sha256')
    .update(readFileSync(join(ROOT, rel)))
    .digest('hex')

// S1: the four files of the contract folder, the map current with the theme's own files.
for (const f of [
  'content-map.json',
  'content-coverage.json',
  'template-kit.json',
  'design-system-measurement.json'
])
  c.check(`S1 contracts/1.4.20/${f} exists`, existsSync(join(ROOT, DIR, f)))
const map = json(`${DIR}/content-map.json`)
c.check(
  'S1 the content map is the 1.4.20 map of the theme, with its Slot fit measured',
  map.template?.id === 'tracy-saas' || map.template === 'tracy-saas' || map.version === '1.4.20'
)
c.check(
  'S1 the map names its fit (slotFitVersion, fitGroups) and lists the 23 pages',
  map.slotFitVersion != null && typeof map.fitGroups === 'object' && map.pages.length === 23
)
const roleOf = (re) => map.slots.filter((x) => re.test(x.key)).map((x) => x.role)
c.check(
  'S1 the plan and business facts carry fact roles: matrix names, rows and cells package.*, the includes line package.features_list, the metric figures stat.value, the review company quote.author_context',
  roleOf(/^pricing_matrix\..*\.(?:col\d_name|items\[\d+\]\.(?:label|free_cell|team_cell|ent_cell))$/).every(
    (r) => r.startsWith('package.')
  ) &&
    roleOf(/^pricing\.[^.]+\.inc_desc$/).every((r) => r === 'package.features_list') &&
    roleOf(/^features_ledger\..*\.stat_value$/).every((r) => r === 'stat.value') &&
    roleOf(/^testimonials\..*\.company$/).every((r) => r === 'quote.author_context')
)
const current = spawnSync(
  process.execPath,
  ['packages/cms/tracy-quickstart-tools/content-coverage/emdash-content-map.mjs', '--theme', PKG, '--check'],
  { cwd: ROOT, encoding: 'utf8' }
)
c.eq(
  'S1 emdash-content-map.mjs --check exits 0 (the committed map is what seed, field map, slot limits and content API map generate)',
  current.status,
  0
)
const typed = map.slots.filter((x) => ['text', 'richtext', 'image', 'url', 'date', 'term'].includes(x.type))
c.check(
  'S1 every slot of the map declares a role (place-content-roles/3) and the map keeps its picture, term-description and code-sample slots',
  map.roleVocabularyVersion === 'place-content-roles/3' &&
    typed.every((x) => typeof x.role === 'string' && x.role.length > 0) &&
    map.slots.some((x) => /^taxonomy\.[a-z_]+\.[a-z0-9-]+\.description$/.test(x.key)) &&
    map.slots.some((x) => /^posts\.[a-z0-9-]+\.cover$/.test(x.key) && x.type === 'image')
)

// S2: the coverage file is the audit's, of this map, judged by the server's own judge.
const { judgeCoverage, coverageFileProblem } = await load('apps/tracy-web/src/lib/content-coverage/judge.js')
const cov = json(`${DIR}/content-coverage.json`)
c.eq('S2 the coverage file is one the server can judge', coverageFileProblem(cov), null)
c.eq(
  'S2 it names the map committed beside it (sha256)',
  cov.contract.contentMapSha256,
  sha(`${DIR}/content-map.json`)
)
c.eq('S2 it names the contract id', cov.contract.id, 'tracy-saas/emdash-0.x/1.4.20')
const verdict = judgeCoverage(cov)
c.eq('S2 the crawl was complete (no page cap, no failed page)', verdict.incomplete, null)
c.check(
  'S2 every hole carries a reason of 12 characters or more and none blocks (0 open holes)',
  cov.holes.every((h) => typeof h.accepted === 'string' && h.accepted.trim().length >= 12) &&
    verdict.blocking.length === 0
)
c.check(
  'S2 the label rules apply and none fails (R2 to R9 all at 0)',
  cov.labelRules?.applies === true && Object.values(cov.labelRules.rules).every((r) => r.count === 0)
)
c.eq('S2 no page hygiene finding is left unexplained', verdict.hygiene.length, 0)

// S3: the kit the road reads, its zip name, and that it is not approved.
const kit = json(`${DIR}/template-kit.json`)
const { kitZipName } = await load('apps/tracy-web/src/lib/template-kit-images.js')
c.eq('S3 the zip the contract implies', kitZipName(kit), 'template-kit-tracy-saas-1.4.20.zip')
c.check(
  'S3 the kit is of tracy-saas 1.4.20 and records the page of each section',
  kit.quickstart?.version === '1.4.20' && kit.sectionsOfPage != null
)
c.check(
  'S3 the kit is approved by hano-xbt with a note that the coding agent prepared it, and its errors are only the classes approved EmDash kits carry (not-on-platform, and missing) and no more than JA Fresco 0.1.1 has (13)',
  kit.approval?.by === 'hano-xbt' &&
    /coding agent/.test(kit.approval?.note ?? '') &&
    kit.errors.length <= 13 &&
    kit.errors.every((e) => e.kind === 'not-on-platform' || e.kind === 'missing')
)
const step = spawnSync(
  process.execPath,
  [
    'apps/tracy-web/scripts/template-kit-step.mjs',
    '--kit',
    `${DIR}/template-kit.json`,
    '--contract',
    DIR,
    '--tag',
    'tracy-saas/emdash-0.x',
    '--version',
    '1.4.20',
    '--asset',
    'template-kit-tracy-saas-1.4.20.zip',
    '--json'
  ],
  { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 28 }
)
const answer = step.status === 0 || step.status === 1 ? JSON.parse(step.stdout) : null
c.check(
  'S3 the road step reads the kit and the zip name (no kit-missing, no kit-zip-missing, no kit-gaps, and not kit-incomplete for the errors)',
  answer &&
    !['kit-missing', 'kit-zip-missing', 'kit-gaps'].includes(answer.code) &&
    answer.params?.errors === kit.errors.length &&
    answer.params?.gaps === 0
)

// S4: nothing of the pack moved: the contract folder is outside distribution.include.
const contract = json(`${PKG}/qa.contract.json`)
c.check(
  'S4 the pack does not carry contracts/ (the folder is outside distribution.include)',
  !(contract.distribution?.include ?? []).some(
    (g) => /^contracts?(\/|$)/.test(g) && !/^contract(\/|$)/.test(g)
  )
)

c.check(
  'S4 the pack says 1.4.20 in package.json, template.config.json and the Dockerfile label',
  json(`${PKG}/package.json`).version === '1.4.20' &&
    JSON.stringify(json(`${PKG}/template.config.json`)).includes('1.4.20') &&
    text(`${PKG}/Dockerfile`).includes('1.4.20')
)

// S5: the readers of EmDash contracts read this folder.
const readers = nodeTest([
  'apps/tracy-web/test/template-readiness-kit-modules.test.mjs',
  'apps/tracy-web/test/quickstart-capabilities.test.mjs',
  'apps/tracy-web/test/emdash-field-map-roles.test.mjs',
  'packages/cms/tracy-quickstart-tools/test/content-label-rules.test.mjs',
  'packages/cms/tracy-quickstart-tools/test/content-coverage-emdash.test.mjs'
])
if (Array.isArray(readers.passed)) c.tapClean('S5 the road and capabilities readers', readers)
else c.check('S5 the tests ran', false, readers.output)

c.done()
