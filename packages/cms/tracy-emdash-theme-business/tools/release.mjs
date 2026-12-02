#!/usr/bin/env node
// Assemble a quickstart release from a packed artifact and a gate-verified clean site, in the
// shape the Joomla/WordPress quickstarts use on JoomlArt-Products/joomlart-products (schema
// tracy-quickstart/v1): one zip anyone can build from, one state snapshot that skips the seed,
// a manifest with hashes, gate results and receipts, SHA256SUMS and the release notes.
//
//   node tools/release.mjs --artifact <packed-dir> --site <clean-site-dir> --report <qa-run>/report.json
//        --out <new-dir> [--version 1.0.0] [--tag tracy-business/emdash-0.x] [--repo owner/name]
//
// The artifact is the output of `distribution.mjs pack` (already an allowlist, already verified by
// qa.mjs against the same contract). The site is the clean install the gate ran against: its
// data/data.db and uploads/ become the snapshot, minus everything that belongs to that one
// machine — the agent user and its token, sign-in state, 404 and audit logs, the local site URL.
// A restored site mints its own agent token (tools/mint-admin.cjs), like the Joomla quickstart
// generates its Cowork token after restore. Nothing here publishes: the last line prints the
// `gh release create --draft` command for a person to run.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync
} from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { parseQuestions } from '../../../site/tracy-site-build-core/src/questions.mjs'
import { SETTING_SCHEMA, validateSetting } from '../../../site/tracy-site-build-core/src/tracy-setting.mjs'
import { isRouteField, localPathProblems, shownOrigin, verifyDistribution } from './distribution.mjs'
import { personalizeProblems, questionProblems } from './personalize-gate.mjs'
import { contentApiProblems } from './content-api-gate.mjs'
import {
  releaseRoleScan,
  ROLE_SCAN_FILE,
  roleScanError
} from '../../../design/tracy-ds-slot/src/release-role-scan.mjs'

const args = process.argv.slice(2)
const opt = (k, d) => (args.includes(k) ? args[args.indexOf(k) + 1] : d)
const sha256 = (buf) => createHash('sha256').update(buf).digest('hex')
const fileHash = (p) => sha256(readFileSync(p))
const fail = (m) => {
  console.error(`!! ${m}`)
  process.exit(1)
}

// ── tracy_site_pages.json: the pages a customer may keep or hide ─────────────────────────────
// Tracy's "Pages" question lists THIS release's own pages: the level-1 items of the primary menu
// in seed/site-model.json (else the first menu), each resolved to the page record its path serves.
// The id is that record's slug (Tracy's engine unpublishes by it); the front page is always listed,
// marked home, and never hidden. A heading without a page is skipped and said. An id that is not
// exactly one page record stops the release here, by name. Same rules as tracy-dev's
// lib/site-pages.mjs, which writes this file for WordPress, Joomla and releases already published.
const sitePagesName = 'tracy_site_pages.json'
const UTILITY_WORDS =
  /(^|[^a-z0-9])(log-?in|log-?out|sign-?in|sign-?up|register|registration|reset|remind|reminder|forgot|password|passwords|profile|2fa|error|404|offline|typography|search|smart-search|tags?|tagged|authors?|writers?|archives?)([^a-z0-9]|$)/i
const VARIANT_LABEL = /^home\b|\bcolou?rs?$/i
const KIT_LABEL = /^(newsletter|e-?mail|form|slides?|style ?guide)\b/i
const KIT_HEADING = /\b(resources?|kit)\b/i
const GENERIC_LABEL = /^(layout|style|detail|default|list view|grid view|video|gallery)\b/i
const cleanLabel = (s) =>
  String(s ?? '')
    .replace(/^#+/, '')
    .replace(/\s+/g, ' ')
    .trim()
/** A main menu read as a tree -> the pages a customer may keep or hide (the Road's REL-2 rule). */
function pagesFromMenu(items, home, warn) {
  const holdsHome = (n) => !!n.home || (n.children ?? []).some(holdsHome)
  const flat = (n) => [n, ...(n.children ?? []).flatMap(flat)]
  const branch = items.find(holdsHome) ?? items.find((n) => /^home$/i.test(cleanLabel(n.label)))
  let homeLabel = branch ? cleanLabel(branch.label) : null
  const variants = []
  if (branch) for (const n of flat(branch)) if (n.id && !n.home) variants.push(cleanLabel(n.label))
  if (!homeLabel) for (const n of items.flatMap(flat)) if (n.home) homeLabel = cleanLabel(n.label)
  const utilities = []
  const kit = []
  const found = []
  const walk = (n, parent) => {
    const label = cleanLabel(n.label)
    if (n.id && !n.home) {
      if (n.utility) utilities.push(label)
      else if (KIT_LABEL.test(label) && KIT_HEADING.test(String(parent ?? ''))) kit.push(label)
      else if (VARIANT_LABEL.test(label)) variants.push(label)
      else found.push({ id: n.id, label, parent })
    }
    for (const c of n.children ?? []) walk(c, label || parent)
  }
  for (const n of items) if (n !== branch) walk(n, null)
  if (variants.length) warn(`skipped as other demos of the home page: ${variants.join(', ')}`)
  if (utilities.length) warn(`skipped as system pages: ${utilities.join(', ')}`)
  if (kit.length) warn(`skipped as kit sample pages: ${kit.join(', ')}`)
  const chosen = new Map()
  for (const p of found) {
    if (chosen.has(p.id))
      warn(`"${p.label}" links the page of "${chosen.get(p.id).label}" again: kept one entry`)
    else chosen.set(p.id, p)
  }
  const pages = []
  const seenIds = new Set([home.homeId])
  for (const p of chosen.values()) {
    if (seenIds.has(p.id)) continue
    seenIds.add(p.id)
    pages.push(p)
  }
  const count = new Map()
  for (const p of pages) count.set(p.label.toLowerCase(), (count.get(p.label.toLowerCase()) ?? 0) + 1)
  const labelOf = (p) => {
    const shared = count.get(p.label.toLowerCase()) > 1
    const generic =
      GENERIC_LABEL.test(p.label) && !p.label.toLowerCase().includes(String(p.parent).toLowerCase())
    return p.parent && (shared || generic) ? `${p.parent} \u203a ${p.label}` : p.label
  }
  return [
    { id: home.homeId, label: homeLabel || home.homeTitle() || 'Home', home: true },
    ...pages.map((p) => ({ id: p.id, label: labelOf(p) }))
  ]
}
/**
 * @param {string} root a packed artifact or a template checkout
 * @returns {{ pages: { id: string, label: string, home?: true }[], warnings: string[] }}
 */
function sitePagesFor(root) {
  const file = path.join(root, 'seed', 'site-model.json')
  if (!existsSync(file)) fail(`${sitePagesName}: ${file} is missing`)
  const model = JSON.parse(readFileSync(file, 'utf8'))
  const locale = model.locales?.default ?? 'en'
  const rows = (model.records ?? []).filter(
    (r) => r.type !== 'site' && (r.locale ?? locale) === locale && r.status !== 'draft'
  )
  const perType = {}
  for (const r of rows) perType[r.type] = (perType[r.type] ?? 0) + 1
  // a page record: a `pages` row, or the one record of a singleton type (about, services_page…)
  const records = rows.filter((r) => r.type === 'pages' || r.type === 'page' || perType[r.type] === 1)
  const home = records.find((r) => r.type === 'home') ?? records.find((r) => r.slug === 'home')
  if (!home) fail(`${sitePagesName}: seed/site-model.json has no home page record`)
  const menu =
    model.menus?.find((m) => m.name === 'primary') ??
    model.menus?.find((m) => /main/.test(m.name)) ??
    model.menus?.[0]
  if (!menu) fail(`${sitePagesName}: seed/site-model.json has no menu`)
  const warnings = menu.name === 'primary' ? [] : [`no "primary" menu: used "${menu.name}"`]
  const labelOf = (item) => item.label?.[locale] ?? Object.values(item.label ?? {})[0] ?? ''
  const recordsAt = (p) => {
    if (p === '/') return [home]
    const seg = p
      .replace(/[?#].*$/, '')
      .replace(/\/+$/, '')
      .split('/')
      .pop()
    const tests = [
      (r) => r.slug === seg,
      (r) => r.type === seg,
      (r) => r.slug === `${seg}_page` || r.type === `${seg}_page`
    ]
    for (const test of tests) {
      const hits = records.filter(test)
      if (hits.length > 0) return hits
    }
    return []
  }
  // The rule Road REL-2 counts with (apps/tracy-web `site-pages/page-rule.js`, ported line for line from tracy-dev's writer): every content
  // page of the main menu at ANY depth, the children of a submenu heading included; never a system page, another demo of the home page or
  // a kit sample page; a label that only means something under its heading carries the heading in front.
  const menuWarn = (m) => warnings.push(m)
  const node = (item) => {
    const label = labelOf(item)
    const children = (item.children ?? []).map(node)
    if (!item.path) return { label, id: null, children }
    const hits = recordsAt(item.path)
    if (hits.length !== 1) {
      warnings.push(`"${label}" (${item.path}) matches ${hits.length} page records: skipped`)
      return { label, id: null, children }
    }
    const slug = hits[0].slug
    return {
      label,
      id: slug,
      home: slug === home.slug || undefined,
      utility:
        [label, slug, item.path].map((n) => String(n ?? '')).find((n) => n && UTILITY_WORDS.test(n)) ?? null,
      children
    }
  }
  const pages = pagesFromMenu(
    (menu.items ?? []).map(node),
    { homeId: home.slug, homeTitle: () => home.values?.title ?? 'Home' },
    menuWarn
  )
  // what Tracy holds the file to: one home, unique ids, a label each, every id one page record
  const problems = []
  const seen = new Set()
  for (const p of pages) {
    if (!String(p.label).trim()) problems.push(`"${p.id}" has no label`)
    if (seen.has(p.id)) problems.push(`"${p.id}" appears twice`)
    seen.add(p.id)
    const n = records.filter((r) => r.slug === p.id).length
    if (n !== 1) problems.push(`id "${p.id}" (${p.label}) matches ${n} page records`)
  }
  if (pages.filter((p) => p.home).length !== 1) problems.push('exactly one page must be home')
  if (problems.length > 0) fail(`${sitePagesName} would be refused:\n  - ${problems.join('\n  - ')}`)
  return { pages, warnings }
}
// `--site-pages <dir>`: print the file a release of that artifact (or checkout) carries, and stop.
if (args.includes('--site-pages')) {
  const { pages, warnings } = sitePagesFor(path.resolve(opt('--site-pages')))
  for (const w of warnings) console.error(`warning: ${w}`)
  console.log(JSON.stringify({ pages }, null, 2))
  process.exit(0)
}

// ── design-system-roles.json: the role scan of the theme source that ships (TCH rule VARS-1) ──
// The scan runs on the packed artifact, before anything slow, and stops the release while anything
// VARS-1 would hold on /ops is left: a hardcoded colour, corner or face with a role, or a required
// role variable no shipped file reads. The report is an asset of the release (VARS-1 reads it, and
// only for this version); its summary for the person building lands beside the release folder.
/**
 * @param {string} templateDir the packed artifact (or a checkout) @param {string} releaseDir
 * @param {string} product @param {string} version
 */
function roleScanFor(templateDir, releaseDir, product, version) {
  const r = releaseRoleScan({
    templateDir,
    releaseDir,
    summaryDir: path.dirname(releaseDir),
    template: product,
    platform: 'emdash',
    version
  })
  if (r.blockers.length) fail(roleScanError(r, templateDir).message)
  return r
}
// `--role-scan <dir> --out <new-dir>`: scan that artifact (or checkout) as a release would, write the
// report into <new-dir>, and stop (exit 1 while it is not clean).
if (args.includes('--role-scan')) {
  const dir = path.resolve(opt('--role-scan'))
  const into = path.resolve(opt('--out') ?? fail('--out <new-dir> required'))
  const cfg = JSON.parse(readFileSync(path.join(dir, 'template.config.json'), 'utf8'))
  const r = roleScanFor(dir, into, cfg.id, opt('--version', cfg.version))
  console.log(JSON.stringify({ file: r.file, summary: r.summary, unresolved: r.report.unresolved }))
  process.exit(0)
}

const artifact = path.resolve(opt('--artifact') ?? fail('--artifact <packed-dir> required'))
const site = path.resolve(opt('--site') ?? fail('--site <clean-site-dir> required'))
const reportPath = path.resolve(opt('--report') ?? fail('--report <qa-run>/report.json required'))
const out = path.resolve(opt('--out') ?? fail('--out <new-dir> required'))
if (existsSync(out)) fail(`${out} exists; the release directory must be new`)
// Read before the slow part (scrub, hashes), so a menu Tracy would refuse costs seconds.
const sitePages = sitePagesFor(artifact)
for (const w of sitePages.warnings) console.error(`warning: ${sitePagesName}: ${w}`)

// 🔒 NO MACHINE PATH IN A PUBLISHED FILE. manifest.json, VERIFICATION.json, README.md and the tracy_*.json files are read on
// other machines; a gate that records the artifact folder or an evidence folder of the builder publishes where the release was built. Three
// places are watched, and a path of this machine (`holdsLocalPath`, distribution.mjs) in any of them stops the release
// (exit 1, the file and JSON pointer named) and removes the half-written folder:
//  1. each metadata file as it is written (`writeRelease`), so the pointer is exact;
//  2. every non-archive file of the release folder once all are written (`guardFolder`): design-system-roles.json, LICENSE,
//     SHA256SUMS and whatever a Tracy module wrote there;
//  3. the text the release GENERATES into its archives, scanned before they are made: README.md and AGENTS.md of the
//     artifact (they ship in the zip), the artifact's own distribution.json and artifact.json, docs/generated/, and the
//     state's data/seed-receipts.json. Authored code and guides are NOT scanned: restore.sh legitimately names a temp folder
//     and a macOS home, and a prose guide may show a command.
const guardRoots = () => [
  process.cwd(),
  path.resolve(import.meta.dirname, '..'),
  artifact,
  site,
  path.dirname(reportPath),
  os.homedir(),
  os.tmpdir()
]
const refuseLocalPaths = (bad) => {
  rmSync(out, { recursive: true, force: true })
  fail(`the release would publish a path of this machine (nothing was released): ${bad.join(', ')}`)
}
/** Local-path problems of one file: `name#/json/pointer` for JSON, `name:line` for text. */
const pathProblemsOf = (name, text) => {
  let doc = text
  if (name.endsWith('.json')) {
    try {
      doc = JSON.parse(text)
    } catch {}
  }
  return localPathProblems(doc, guardRoots(), name.endsWith('.json') ? '' : name, undefined, (pointer) =>
    isRouteField(name, pointer)
  ).map((b) => (b.startsWith(name) ? b : `${name}#${b}`))
}
const writeRelease = (file, content) => {
  const name = path.basename(file)
  const bad = pathProblemsOf(name, typeof content === 'string' ? content : content.toString('utf8'))
  if (bad.length > 0) refuseLocalPaths(bad)
  writeFileSync(file, content)
}
const guardFolder = () => {
  const bad = []
  for (const name of readdirSync(out))
    if (!/\.(zip|tar\.gz|tgz)$/.test(name))
      bad.push(...pathProblemsOf(name, readFileSync(path.join(out, name), 'utf8')))
  if (bad.length > 0) refuseLocalPaths(bad)
}
/** The generated or shipped-as-is text of the artifact that goes into the zip (see 3. above). */
const guardArchiveText = () => {
  const bad = []
  const files = ['README.md', 'AGENTS.md', 'distribution.json', 'artifact.json']
  const generated = path.join(artifact, 'docs', 'generated')
  if (existsSync(generated)) for (const f of readdirSync(generated)) files.push(`docs/generated/${f}`)
  for (const rel of files) {
    const p = path.join(artifact, rel)
    if (existsSync(p) && statSync(p).isFile())
      bad.push(...pathProblemsOf(`zip:${rel}`, readFileSync(p, 'utf8')))
  }
  const receipts = path.join(site, 'data', 'seed-receipts.json')
  if (existsSync(receipts))
    bad.push(...pathProblemsOf('state:data/seed-receipts.json', readFileSync(receipts, 'utf8')))
  if (bad.length > 0) refuseLocalPaths(bad)
}
// ── identity: everything comes from the shipped bytes, never from this checkout ─────────────
const tcfg = JSON.parse(readFileSync(path.join(artifact, 'template.config.json'), 'utf8'))
const pkg = JSON.parse(readFileSync(path.join(artifact, 'package.json'), 'utf8'))
const dist = JSON.parse(readFileSync(path.join(artifact, 'distribution.json'), 'utf8'))
const report = JSON.parse(readFileSync(reportPath, 'utf8'))
const product = tcfg.id
const version = opt('--version', tcfg.version)
// 🔒 ONE VERSION. The release tag's version and the template's own (template.config.json, which
// artifact.json, the Dockerfile label and the `check` stage all read) used to be allowed to differ:
// Business 1.3.0 shipped a template that called itself 1.0.0, so the Build card and the image
// label named a release that never existed (measured 25/09/2026). The template's version is bumped
// BEFORE pack — the artifact hash is measured over it — and the tag simply repeats it.
if (version !== tcfg.version)
  fail(
    `--version ${version} != template.config.json version ${tcfg.version}: bump the template (package.json, template.config.json, Dockerfile label) and pack again`
  )
const cmsVersion = pkg.dependencies?.emdash ?? fail('artifact package.json pins no emdash version')
const line = `emdash-${cmsVersion.split('.')[0]}.x`
const tag = opt('--tag', `${product}/${line}`)
const repo = opt('--repo', 'JoomlArt-Products/joomlart-products')
// Asset names carry the CMS the way the Joomla ones carry `j6`: tracy-business-emdash-quickstart-1.0.0.zip
const slug = `${product}-emdash`

// The artifact must still verify: a hand-edited copy is not the thing the gate measured.
const v = verifyDistribution(artifact)
if (v.errors?.length) fail(`artifact does not verify: ${v.errors.join('; ')}`)
// Before the slow part: a release whose source still hardcodes a role is not cut at all.
roleScanFor(artifact, out, product, version)
// The fleet turns this zip into a running site with `docker build` on the unpacked directory. A
// package the contract let through without these (an older kit, a hand-written allowlist) packs,
// uploads and dies on the host at "app.new/Dockerfile: no such file" — measured 16/09/2026 with
// tracy-saas. Refuse here, where the fix is one commit away, not on a customer's provision.
for (const needed of ['Dockerfile', 'tools/docker-entrypoint.sh'])
  if (!existsSync(path.join(artifact, needed)))
    fail(
      `the packed template has no ${needed}; the fleet cannot build it (add it and list it in distribution.include/required)`
    )
// 🔒 A TEMPLATE THAT CANNOT PUT THE CUSTOMER'S OWN WORDS IN IS NOT READY TO SHIP, AND IT FAILS
// SILENTLY — the reasons, and what it cost on tracy-saas, are in tools/personalize-gate.mjs.
{
  const problems = personalizeProblems(artifact)
  if (problems.length > 0) fail(problems.join('\n  - '))
}
// 🔒 A TEMPLATE TRACY CANNOT READ, OR WHOSE PAGES NAME NO SOURCE, ALSO SHIPS SILENTLY: the site
// serves and every gate is green, while Tracy's agent edits blind — tools/content-api-gate.mjs.
{
  const problems = contentApiProblems(artifact)
  if (problems.length > 0) fail(problems.join('\n  - '))
}
if (
  report.artifactHash &&
  report.artifactHash !== `sha256:${dist.artifactHash}` &&
  report.artifactHash !== dist.artifactHash
)
  fail(`report artifactHash ${report.artifactHash} is not this artifact (${dist.artifactHash})`)

// ── secrets: refuse before writing anything ──────────────────────────────────────────────────
const walk = (d, base = d) =>
  readdirSync(d).flatMap((n) => {
    const p = path.join(d, n)
    return statSync(p).isDirectory() ? walk(p, base) : [path.relative(base, p)]
  })
const DENY_FILES =
  /(^|\/)(\.env(\..*)?|.*\.token|data\.db.*|seed-receipts\.json|node_modules\/|dist\/|evidence\/|uploads\/)/
// A real agent token is ec_pat_ + 43 base64url chars; test fixtures are shorter on purpose.
const DENY_TEXT = [
  /ec_pat_[A-Za-z0-9_-]{40,}/,
  /gh[pousr]_[A-Za-z0-9]{20,}/,
  /github_pat_[A-Za-z0-9_]{20,}/,
  /sk-[A-Za-z0-9]{20,}/,
  /AKIA[0-9A-Z]{16}/
]
for (const f of walk(artifact)) {
  if (f !== '.env.example' && DENY_FILES.test(f))
    fail(`artifact carries runtime state or a secret file: ${f}`)
  if (/\.(mjs|cjs|js|ts|tsx|astro|json|md|sh|css|yaml|yml|txt)$/.test(f)) {
    const text = readFileSync(path.join(artifact, f), 'latin1')
    for (const re of DENY_TEXT) if (re.test(text)) fail(`secret-shaped string in ${f} (${re})`)
  }
}

// ── state snapshot: copy, scrub, vacuum, then check the scrub held ───────────────────────────
const stage = path.join(out, '_stage')
mkdirSync(path.join(stage, 'data'), { recursive: true })
const dbSrc = path.join(site, 'data', 'data.db')
if (!existsSync(dbSrc)) fail(`no ${dbSrc}; --site must be a site that has run`)
const db = path.join(stage, 'data', 'data.db')
// `.backup` gives a consistent copy even if the site is still serving; a plain cp would not.
execFileSync('sqlite3', [dbSrc, `.backup '${db}'`])
const sql = (q) => execFileSync('sqlite3', [db, q], { encoding: 'utf8' }).trim()
// `users` stays: the agent account (email + role, no credential) is what keeps EmDash's setup
// marked complete — without a user the site reports `needsSetup` and bootstrap would seed twice.
// mint-admin.cjs reuses that user by email and mints a fresh token for it.
const SCRUB = [
  ['_emdash_api_tokens', 'agent token (hash) — re-minted per site'],
  ['auth_tokens', 'sign-in state'],
  ['auth_challenges', 'sign-in state'],
  ['credentials', 'passkeys'],
  ['oauth_accounts', 'linked accounts'],
  ['_emdash_oauth_tokens', 'OAuth state'],
  ['_emdash_oauth_clients', 'OAuth state'],
  ['_emdash_authorization_codes', 'OAuth state'],
  ['_emdash_device_codes', 'OAuth state'],
  ['_emdash_404_log', 'this machine’s traffic'],
  ['_emdash_rate_limits', 'this machine’s traffic'],
  ['_emdash_media_upload_attempts', 'this machine’s traffic'],
  ['audit_logs', 'this machine’s history'],
  // EmDash ≥0.40 site transfer (migration 084): operations, approvals and staged payloads of
  // this machine's transfers, never a new site's.
  ['_emdash_transfer_approvals', 'this machine’s transfers'],
  ['_emdash_transfer_media_blobs', 'this machine’s transfers'],
  ['_emdash_transfer_package_index', 'this machine’s transfers'],
  ['_emdash_transfer_staged_files', 'this machine’s transfers'],
  ['_emdash_transfer_identity_map', 'this machine’s transfers'],
  ['_emdash_transfer_operations', 'this machine’s transfers'],
  ['_emdash_redirect_write_lock', 'this machine’s write lease (cleared; the singleton row stays)']
]
// 🔒 A SINGLETON ROW IS CLEARED, NEVER DELETED. `_emdash_redirect_write_lock` holds exactly one row
// (id 1, put there by migration 081) that every redirect write takes a lease on with an UPDATE ...
// WHERE id = 1. Deleting it left no row to lease, so every redirect create/update/delete on a restored
// site answered REDIRECT_BUSY forever — measured 04/10/2026 on the published Base 0.3.0, Business 1.5.1
// and SaaS 1.2.0 states (EmDash 1.0.1) and again on 1.1.0; the migration never runs again, so nothing puts the row back.
const KEEP_ROW = new Map([
  ['_emdash_redirect_write_lock', "update _emdash_redirect_write_lock set token = '', expires_at = 0"]
])
const scrubbed = {}
for (const [table, why] of SCRUB) {
  const n = Number(sql(`select count(*) from ${table}`))
  if (KEEP_ROW.has(table)) sql(KEEP_ROW.get(table))
  else sql(`delete from ${table}`)
  scrubbed[table] = {
    removed: KEEP_ROW.has(table) ? 0 : n,
    ...(KEEP_ROW.has(table) ? { cleared: n } : {}),
    why
  }
}
const audit = Number(sql(`select count(*) from _plugin_storage where plugin_id='audit-log'`))
sql(`delete from _plugin_storage where plugin_id='audit-log'`)
scrubbed['_plugin_storage:audit-log'] = { removed: audit, why: 'seeding history of this machine' }
// The site URL is the one thing a restore must set itself; leaving the local one behind makes
// absolute links point at a laptop.
sql(`delete from options where name in ('emdash:site_url','system:scheduler:last_completed_at')`)
sql('vacuum')
for (const [table] of SCRUB) {
  if (KEEP_ROW.has(table)) {
    if (sql(`select count(*) from ${table} where token <> '' or expires_at <> 0`) !== '0')
      fail(`scrub failed: ${table} still holds a lease`)
    if (sql(`select count(*) from ${table} where id = 1`) !== '1')
      fail(`scrub failed: ${table} lost its singleton row`)
  } else if (sql(`select count(*) from ${table}`) !== '0') fail(`scrub failed: ${table}`)
}
if (sql(`select count(*) from options where name='emdash:site_url'`) !== '0') fail('scrub failed: site_url')
// Content stays untouched — say how much, so a restore can be checked against the snapshot.
const collections = Object.fromEntries(
  sql(`select name from sqlite_master where type='table' and name like 'ec\\_%' escape '\\' order by name`)
    .split('\n')
    .filter(Boolean)
    .map((t) => [t.slice(3), Number(sql(`select count(*) from ${t}`))])
)
const media = Number(sql('select count(*) from media'))
copyFileSync(path.join(site, 'data', 'seed-receipts.json'), path.join(stage, 'data', 'seed-receipts.json'))
const uploads = walk(path.join(site, 'uploads'))
if (uploads.length !== media) console.warn(`?? ${uploads.length} files in uploads/ vs ${media} media rows`)
mkdirSync(path.join(stage, 'uploads'))
for (const f of uploads) copyFileSync(path.join(site, 'uploads', f), path.join(stage, 'uploads', f))

// ── assets ───────────────────────────────────────────────────────────────────────────────────
const zipName = `${slug}-quickstart-${version}.zip`
const stateName = `${slug}-state-${version}.tar.gz`
guardArchiveText()
execFileSync('zip', ['-q', '-r', '-X', path.join(out, zipName), '.'], { cwd: artifact })
execFileSync('tar', ['-czf', path.join(out, stateName), '-C', stage, 'data', 'uploads'])
rmSync(stage, { recursive: true })
const asset = (name) => {
  const p = path.join(out, name)
  return { file: name, bytes: statSync(p).size, sha256: fileHash(p) }
}
// The state tarball must not carry the token file or a live DB row — list the tar, don't trust the copy.
const tarList = execFileSync('tar', ['-tzf', path.join(out, stateName)], { encoding: 'utf8' })
if (/\.token$/m.test(tarList)) fail('state snapshot lists a token file')

// ── manifest, verification, sums, notes ──────────────────────────────────────────────────────
const gates = Object.fromEntries(Object.entries(report.gates ?? {}).map(([k, g]) => [k, g.status]))
const receipts = Object.fromEntries(
  Object.entries(report.gates ?? {})
    .filter(([, g]) => g.receipt)
    .map(([k, g]) => [k, { reviewer: g.receipt.reviewer, method: g.receipt.method, status: g.status }])
)
/** @param {string} root the packed artifact */
function questionsFor(root) {
  const file = 'seed/questions.json'
  const full = path.join(root, file)
  if (!existsSync(full)) return null
  const doc = JSON.parse(readFileSync(full, 'utf8'))
  if (doc.schemaVersion !== 'tracy-questions/v1' || !Array.isArray(doc.questions))
    fail(`${file} is not a tracy-questions/v1 document`)
  return {
    file,
    sha256: fileHash(full),
    owner: doc.owner,
    count: doc.questions.length,
    languages: doc.languages
  }
}

const manifest = {
  schemaVersion: 'tracy-quickstart/v1',
  product,
  version,
  release: tag,
  repository: repo,
  cms: { name: 'emdash', version: cmsVersion },
  artifact: zipName,
  ...asset(zipName),
  format:
    'zip of the packed template source (build with pnpm + Docker or node); distribution.json inside carries the per-file checksums',
  defaultTemplate: product,
  templateVersion: tcfg.version,
  license: pkg.license,
  languages: { live: tcfg.locales, default: tcfg.defaultLocale },
  agent: { token: 'minted per site after restore (tools/mint-admin.cjs, tools/bootstrap-site.sh)' },
  template: {
    artifactHash: dist.artifactHash,
    contractHash: dist.contractHash,
    files: Object.keys(dist.checksums).length
  },
  // The questionnaire this template asks a customer (tracy-questions/v1), packed inside the zip at
  // seed/questions.json and pinned here so the catalogue can carry it and a gate can hold the two
  // equal. `null` when the template ships none — said out loud, so the catalogue falls back to the
  // CMS default on purpose and not by omission.
  questions: questionsFor(artifact),
  state: {
    ...asset(stateName),
    contents:
      'data/data.db (SQLite, scrubbed; keeps the agent user row without credentials), data/seed-receipts.json, uploads/',
    scrubbed,
    collections,
    media
  },
  gates,
  receipts
}
writeRelease(path.join(out, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n')
writeRelease(
  path.join(out, 'VERIFICATION.json'),
  JSON.stringify(
    {
      release: tag,
      version,
      report: {
        startedAt: report.startedAt,
        finishedAt: report.finishedAt,
        origin: shownOrigin(report.origin),
        status: report.status,
        node: report.node
      },
      gates: report.gates,
      artifactHash: dist.artifactHash,
      contractHash: dist.contractHash,
      state: { scrubbed, collections, media }
    },
    null,
    2
  ) + '\n'
)
const notes = `## ${tcfg.label} ${version} for EmDash ${cmsVersion}

Tracy quickstart: ${pkg.description}

- EmDash ${cmsVersion} on Astro SSR (Node ${report.node ?? '24'}), Tailwind CSS 4, shadcn/ui; ${tcfg.locales.join('/').toUpperCase()} content, row-per-locale.
- Agent-ready: \`AGENTS.md\` + \`docs/\` ship inside the zip; the admin API token is minted per site (\`tools/mint-admin.cjs\`).
- Verified: ${Object.entries(gates)
  .map(([k, s]) => `${k} ${s}`)
  .join(' · ')} (\`VERIFICATION.json\`).
- License: ${pkg.license} (\`LICENSE\` inside the zip).

### Install

\`\`\`
unzip ${zipName} -d ${slug} && cd ${slug}
tar -xzf ../${stateName}            # optional: skip the seed, start with the demo content in place
docker build -t ${slug}:${version} . && docker run -d -p 4321:4321 -v "$PWD/data:/app/data" -v "$PWD/uploads:/app/uploads" -e EMDASH_SITE_URL=https://your.host ${slug}:${version}
tools/bootstrap-site.sh http://127.0.0.1:4321 ./data   # seeds when the state was not restored; mints the agent token either way
\`\`\`

Without Docker: \`pnpm install --frozen-lockfile && pnpm build && node dist/server/entry.mjs\` (Node ≥ 22.23.4).

### Files

| File | Bytes | SHA-256 |
|---|---:|---|
| ${zipName} | ${manifest.bytes} | ${manifest.sha256} |
| ${stateName} | ${manifest.state.bytes} | ${manifest.state.sha256} |
`
writeRelease(path.join(out, 'README.md'), notes)
copyFileSync(path.join(artifact, 'LICENSE'), path.join(out, 'LICENSE'))
// The two files TRACY reads (ADR 0017). They are not the manifest above: that one is the
// publisher's record, this pair is the contract the product is held to — so they are composed with
// the product's own module and validated here, where a bad one costs a re-release rather than a
// customer's build. `install` names files of THIS release; the validator is given the very list
// that goes into SHA256SUMS below.
const settingName = 'tracy_setting.json'
const questionsName = 'tracy_site_question.json'
const seededQuestions = path.join(artifact, 'seed', 'questions.json')
const setting = {
  schemaVersion: SETTING_SCHEMA,
  platform: 'emdash',
  label: tcfg.label,
  version,
  cms: cmsVersion,
  install: {
    source: { file: zipName, sha256: manifest.sha256 },
    state: { file: stateName, sha256: manifest.state.sha256 }
  },
  template: product,
  languages: tcfg.locales
}
{
  const assets = [
    'manifest.json',
    'VERIFICATION.json',
    'README.md',
    'LICENSE',
    zipName,
    stateName,
    settingName,
    ROLE_SCAN_FILE
  ]
  const problems = validateSetting(setting, { assets })
  if (problems.length > 0) fail(`${settingName} would be refused:\n  - ${problems.join('\n  - ')}`)
}
writeRelease(path.join(out, settingName), `${JSON.stringify(setting, null, 2)}\n`)

const questionsRaw = readFileSync(seededQuestions, 'utf8')
{
  const problems = questionProblems(questionsRaw)
  if (problems.length > 0) fail(`${questionsName} would be refused:\n  - ${problems.join('\n  - ')}`)
}
// Copied byte for byte — the set is authored in seed/questions.json and nowhere else; the personalize
// gate above already refused a package without it. Parsed twice on purpose: the kit's refusal, then
// TCH's stricter one, so a set the repository gate would refuse never reaches a release.
parseQuestions(questionsRaw, { where: seededQuestions })
writeRelease(path.join(out, questionsName), questionsRaw)

writeRelease(path.join(out, sitePagesName), `${JSON.stringify({ pages: sitePages.pages }, null, 2)}\n`)

const sums = [
  'manifest.json',
  'VERIFICATION.json',
  'README.md',
  'LICENSE',
  zipName,
  stateName,
  settingName,
  questionsName,
  sitePagesName,
  ROLE_SCAN_FILE
]
writeRelease(
  path.join(out, 'SHA256SUMS'),
  sums.map((f) => `${fileHash(path.join(out, f))}  ${f}`).join('\n') + '\n'
)

guardFolder()
console.log(
  JSON.stringify(
    {
      out,
      tag,
      version,
      cms: cmsVersion,
      artifactHash: dist.artifactHash,
      gates,
      receipts: Object.keys(receipts).length,
      collections,
      media
    },
    null,
    2
  )
)
console.log(
  `\nDraft release (a person runs this; it does not run here):\n  gh release create '${tag}' -R ${repo} --draft --title 'Quickstart: ${tcfg.label} / EmDash ${cmsVersion.split('.').slice(0, 2).join('.')}' --notes-file '${path.join(out, 'README.md')}' ${[...sums, 'SHA256SUMS'].map((f) => `'${path.join(out, f)}'`).join(' ')}`
)
