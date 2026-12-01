// `pnpm install --frozen-lockfile` stops with ENOENT when pnpm-workspace.yaml names a patch file
// (patchedDependencies) that the image build never copied. The Dockerfile copies only what it names,
// so every patch file the workspace lists has to come in through `COPY patches`.
import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const read = (f) => readFileSync(path.join(ROOT, f), 'utf8')

test('the Dockerfile copies patches/ before pnpm install, and every patch the workspace names is there', () => {
  const docker = read('Dockerfile')
  const copy = docker.indexOf('COPY patches ./patches')
  const install = docker.indexOf('RUN pnpm install --frozen-lockfile')
  assert.ok(copy > 0, 'COPY patches ./patches is missing')
  assert.ok(copy < install, 'patches/ must be copied before pnpm install')
  const named = [...read('pnpm-workspace.yaml').matchAll(/^\s+\S+:\s+(patches\/\S+)\s*$/gm)].map((m) => m[1])
  assert.ok(named.length > 0, 'no patchedDependencies found')
  for (const f of named)
    assert.ok(existsSync(path.join(ROOT, f)), `${f} is named by pnpm-workspace.yaml but missing`)
})
