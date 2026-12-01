// What the Road to live reads in the released package and a local `road-precheck` does not (it runs the
// Customize and Design system checks only, and asks Google Fonts nothing unless told to).
//
// 1. `pnpm install --frozen-lockfile` reads every patch file named under `patchedDependencies` in
// pnpm-workspace.yaml and stops with ENOENT when one is missing. The Dockerfile copies only the
// manifest files before the install, so it must copy patches/ there as well; the fleet's demo
// build died on this ("could not build tracy/tracy-impact-emdash:0.1.0", ENOENT on
// patches/picomatch@2.3.2.patch) while the source tree, which has the folder, built fine.
import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = new URL('../', import.meta.url)
const read = (f) => readFileSync(new URL(f, root), 'utf8')

/** Patch files named by the `patchedDependencies:` block of a pnpm-workspace.yaml. */
export function patchFiles(yaml) {
  const out = []
  let inBlock = false
  for (const line of yaml.split(/\r?\n/)) {
    if (/^patchedDependencies:\s*$/.test(line)) inBlock = true
    else if (inBlock && /^\S/.test(line) && !line.startsWith('#')) inBlock = false
    else if (inBlock) {
      const m = line.match(/^\s+\S+:\s*(\S+)\s*$/)
      if (m) out.push(m[1].replace(/^['"]|['"]$/g, ''))
    }
  }
  return out
}

/** Index of the first `RUN pnpm install` and the paths COPYed from the context before it. */
export function copiedBeforeInstall(dockerfile) {
  const lines = dockerfile
    .split(/\r?\n/)
    .filter((l) => !/^\s*#/.test(l))
    .join('\n')
    .replace(/\\\r?\n/g, ' ')
    .split('\n')
  const copied = []
  for (const l of lines) {
    if (/^RUN\s.*pnpm install/.test(l)) return copied
    const m = l.match(/^COPY\s+(?!--from)(.+)$/)
    if (m) copied.push(...m[1].trim().split(/\s+/).slice(0, -1))
  }
  return null
}

test('every patch the workspace names exists and is copied before the install', () => {
  const patches = patchFiles(read('pnpm-workspace.yaml'))
  assert.ok(patches.length > 0, 'the fixture is meaningless without a patch')
  const copied = copiedBeforeInstall(read('Dockerfile'))
  assert.ok(copied, 'the Dockerfile has no `RUN pnpm install`')
  for (const p of patches) {
    assert.ok(existsSync(new URL(p, root)), `${p} is named in pnpm-workspace.yaml but missing`)
    const dir = p.split('/')[0]
    assert.ok(
      copied.some((c) => c === p || c === dir || c === `${dir}/`),
      `Dockerfile does not COPY ${dir}/ before \`pnpm install\``
    )
  }
})

test('the readers catch the failure they exist for', () => {
  assert.deepEqual(patchFiles('a: 1\npatchedDependencies:\n  x@1: patches/x.patch\n'), ['patches/x.patch'])
  const broken = 'FROM n\nCOPY package.json pnpm-lock.yaml ./\nRUN pnpm install --frozen-lockfile\nCOPY . .\n'
  assert.deepEqual(copiedBeforeInstall(broken), ['package.json', 'pnpm-lock.yaml'])
})

// 2. LANG-2 (Customize your site) reads every .css/.json/.astro/.ts/.js/.mjs file of the package for a
// fonts.googleapis.com address and treats each family in it as one the template asks of Google Fonts. A test that spells a
// real family (two that Google serves without Vietnamese letters) made the Road fail the template for fonts it never
// loads. A family may be one the package ships (src/fonts.json) or a made-up `Sample…` name (Google serves nothing under it, so
// the Road cannot judge it; JA Fresco's tests do the same).
const ROOT = path.dirname(fileURLToPath(new URL('../package.json', import.meta.url)))
const SCANNED = /\.(css|php|html?|json|astro|less|scss|ts|js|mjs)$/i
const SKIP = new Set([
  'node_modules',
  'dist',
  '.astro',
  '.emdash',
  'data',
  'uploads',
  '.git',
  'source',
  'evidence'
])

function files(dir) {
  return readdirSync(dir).flatMap((name) => {
    if (SKIP.has(name)) return []
    const p = path.join(dir, name)
    return statSync(p).isDirectory() ? files(p) : SCANNED.test(name) ? [p] : []
  })
}

/** The families a fonts.googleapis.com address asks for (`family=A+B:400|C`, `family=A&family=B`). */
export function googleFamilies(text) {
  const out = []
  for (const m of text.matchAll(/fonts\.googleapis\.com\/css2?\?[^"'`)\s<>]+/g))
    for (const f of m[0].matchAll(/family=([^&:;|]+)/g))
      out.push(decodeURIComponent(f[1].replace(/\+/g, ' ')))
  return out
}

test('no file the Road scans asks Google Fonts for a family the package does not ship', () => {
  const shipped = new Set(
    JSON.parse(readFileSync(new URL('src/fonts.json', root), 'utf8')).map((f) => f.name)
  )
  const asked = []
  for (const file of files(ROOT))
    for (const family of googleFamilies(readFileSync(file, 'utf8')))
      if (!shipped.has(family) && !family.startsWith('Sample'))
        asked.push(`${path.relative(ROOT, file)}: ${family}`)
  assert.deepEqual(asked, [], 'a family the template does not ship reaches LANG-2 as one it loads')
})

test('the font reader sees what it must', () => {
  assert.deepEqual(googleFamilies("a('https://fonts.googleapis.com/css?family=Samplesans:300,400')"), [
    'Samplesans'
  ])
  assert.deepEqual(
    googleFamilies('https://fonts.googleapis.com/css2?family=Samplefont:wght@400&family=Samplesans'),
    ['Samplefont', 'Samplesans']
  )
})
