// Every tool the shipped guidance tells a reader to run exists in the package (a doc that names a missing tool sends an agent nowhere).
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { test } from 'node:test'

const root = new URL('../', import.meta.url)
const docs = [
  'README.md',
  'AGENTS.md',
  'docs/install.md',
  'docs/checks-and-recovery.md',
  'docs/content-api.md',
  'docs/architecture.md'
]

test('every tools/<name> a shipped doc names is a file of the package', () => {
  const missing = []
  for (const f of docs) {
    if (!existsSync(new URL(f, root))) continue
    for (const m of readFileSync(new URL(f, root), 'utf8').matchAll(
      /tools\/([A-Za-z0-9_-]+\.(?:mjs|cjs|sh))/g
    ))
      if (!existsSync(new URL(`tools/${m[1]}`, root))) missing.push(`${f}: tools/${m[1]}`)
  }
  assert.deepEqual([...new Set(missing)], [])
})
