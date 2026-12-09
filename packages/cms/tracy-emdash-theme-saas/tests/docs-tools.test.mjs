// The shipped guidance matches the package: every tool it names exists, the admin account and the owner variable are named,
// the versions it states are the ones in package.json, and nothing it says contradicts the licence or the API it describes.
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { test } from 'node:test'

const root = new URL('../', import.meta.url)
const read = (f) => readFileSync(new URL(f, root), 'utf8')
const docs = [
  'README.md',
  'AGENTS.md',
  'docs/install.md',
  'docs/checks-and-recovery.md',
  'docs/content-api.md',
  'docs/content-model.md',
  'docs/content-rules.md',
  'docs/architecture.md'
]

test('every tools/<name> a shipped doc names is a file of the package', () => {
  const missing = []
  for (const f of docs) {
    if (!existsSync(new URL(f, root))) continue
    for (const m of read(f).matchAll(/tools\/([A-Za-z0-9_-]+\.(?:mjs|cjs|sh))/g))
      if (!existsSync(new URL(`tools/${m[1]}`, root))) missing.push(`${f}: tools/${m[1]}`)
  }
  assert.deepEqual([...new Set(missing)], [])
})

test('the install guide names the admin account and when the owner variable must be set', () => {
  const install = read('docs/install.md')
  assert.match(install, /tracy-agent@tracy\.ai/)
  assert.match(install, /TRACY_OWNER_EMAIL[^\n]*before/i)
  assert.match(read('README.md'), /tracy-agent@tracy\.ai/)
  // the email link needs mail: the guide says so, and gives the command that works
  assert.match(install, /SMTP must be configured first|need SMTP/i)
  assert.match(install, /configure-smtp\.mjs --site <origin> --from <sender address>/)
})

test('the built-site commands set EMDASH_SITE_URL, as clean-install.sh does', () => {
  assert.match(read('tools/clean-install.sh'), /EMDASH_SITE_URL/)
  for (const f of ['docs/install.md', 'README.md'])
    assert.match(read(f), /node dist\/server\/entry\.mjs[^\n]*/)
  for (const f of ['docs/install.md', 'README.md'])
    for (const m of read(f).matchAll(/^HOST=[^\n]*node dist\/server\/entry\.mjs/gm))
      assert.match(m[0], /EMDASH_SITE_URL=/, `${f}: ${m[0]}`)
})

test('the EmDash version the docs state is the one the package pins', () => {
  const pinned = JSON.parse(read('package.json')).dependencies.emdash
  const minor = pinned.split('.').slice(0, 2).join('.')
  assert.match(read('README.md'), new RegExp(`EmDash ${minor.replace('.', '\\.')}`))
  assert.doesNotMatch(read('README.md'), /EmDash \*\*0\.37/)
  assert.match(
    read('docs/content-api.md'),
    new RegExp(`Entry points \\(EmDash ${minor.replace('.', '\\.')}\\)`)
  )
})

test('the licence is not called undecided, and the API doc does not describe a field the API no longer returns', () => {
  assert.doesNotMatch(read('docs/checks-and-recovery.md'), /undecided/i)
  assert.match(read('LICENSE'), /GNU GENERAL PUBLIC LICENSE|GPL/i)
  assert.doesNotMatch(read('docs/content-api.md'), /liveData/)
})

test('the commands that need files outside the closed package are marked', () => {
  const checks = read('docs/checks-and-recovery.md')
  for (const row of checks.split('\n').filter((l) => /qa\.contract\.json/.test(l) && l.startsWith('|')))
    assert.match(row, /build repository only/, row.slice(0, 80))
})

test('the editability example gives the entry address form and the field input id', () => {
  const checks = read('docs/checks-and-recovery.md')
  assert.match(checks, /\/_emdash\/admin\/content\/hero\/<entry id>/)
  assert.match(checks, /--field field-sub/)
})

test('the guidance on the code face matches the stylesheet that sets it', () => {
  const rules = read('docs/content-rules.md')
  assert.match(rules, /--ds-font-mono/)
  assert.match(read('src/styles/global.css'), /font-family: var\(--ds-font-mono, var\(--font-mono\)\)/)
})
