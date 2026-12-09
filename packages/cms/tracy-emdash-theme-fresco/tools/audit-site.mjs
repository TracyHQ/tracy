// The routing audit of this template, seeded with every published route. `audit.mjs` (the kit's tool) only follows links from the
// roots it is given, and this site's header has no Blog item (DECISIONS D20), so `node tools/audit.mjs <site> <out>` reaches 7 of the
// 20 pages and still says `complete`. This wrapper starts the kit's audit from `/`, every route of seed/site-model.json and the
// routes the model does not list (template.config.json -> audit.extraRoots, the Search page), then REFUSES to call the crawl
// complete when one of those routes was not reached with the status it must have. It changes no kit file.
//   node tools/audit-site.mjs <base-url> <out-dir> [any other audit.mjs flag: --viewports 1440,390 --max 400 --config f]
// Output: <out-dir>/audit.json as audit.mjs writes it (a route that was not reached is a finding and sets `complete` to false);
// exit 0 when the crawl is complete and clean, 1 otherwise. For the `routing` gate of qa.mjs, which runs the link-only audit itself,
// run this into <qa run>/audit and aggregate with `qa.mjs --reuse <qa run>` (docs/checks-and-recovery.md).
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))

/** The routes that must be reached: `/`, the site model's routes, the config's extra roots. Order kept, no duplicates. */
export function publishedRoutes(model, config) {
  const out = ['/']
  for (const r of model?.routes ?? [])
    if (typeof r?.path === 'string' && r.path.startsWith('/')) out.push(r.path)
  for (const p of config?.audit?.extraRoots ?? []) out.push(p)
  return [...new Set(out)]
}

/** Routes of `want` that the audit did not reach with a 200 (or the 404 a route may be declared to give). */
export function unreached(audit, want) {
  const got = new Map((audit?.pages ?? []).map((p) => [p.path, p.status]))
  return want.filter((p) => got.get(p) !== 200)
}

function main(argv) {
  const own = []
  const rest = []
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--roots')
      i++ // roots are this tool's to choose
    else if (own.length < 2 && !argv[i].startsWith('--')) own.push(argv[i])
    else rest.push(argv[i])
  }
  const [base, out] = own
  if (!base || !out) {
    console.error('usage: audit-site.mjs <base-url> <out-dir> [audit.mjs flags except --roots]')
    return 2
  }
  const at = (flag, d) => (rest.includes(flag) ? rest[rest.indexOf(flag) + 1] : d)
  const configFile = at('--config', 'template.config.json')
  const config = existsSync(configFile) ? JSON.parse(readFileSync(configFile, 'utf8')) : {}
  const model = JSON.parse(readFileSync(path.join(HERE, '..', 'seed', 'site-model.json'), 'utf8'))
  const want = publishedRoutes(model, config)
  const r = spawnSync(
    process.execPath,
    [path.join(HERE, 'audit.mjs'), base, out, ...rest, '--roots', want.join(',')],
    {
      stdio: 'inherit'
    }
  )
  const file = path.join(out, 'audit.json')
  if (!existsSync(file)) return r.status ?? 2
  const audit = JSON.parse(readFileSync(file, 'utf8'))
  const missed = unreached(audit, want)
  for (const p of missed) {
    audit.findings.push({
      path: p,
      issue: 'a published route was not reached with status 200 (audit-site.mjs)'
    })
    console.log(`UNREACHED ${p}`)
  }
  if (missed.length) {
    audit.summary.complete = false
    audit.summary.unreachedRoutes = missed
  }
  audit.summary.publishedRoutes = want.length
  writeFileSync(file, `${JSON.stringify(audit, null, 2)}\n`)
  console.log(
    `audit-site: ${audit.summary.pages} pages from ${want.length} published routes; ${missed.length} unreached; complete=${audit.summary.complete}`
  )
  return audit.summary.complete && !audit.findings.length ? 0 : 1
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1]))
  process.exit(main(process.argv.slice(2)))
