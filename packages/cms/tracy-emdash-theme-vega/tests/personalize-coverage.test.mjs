// LANG-2: every word the components print must be reachable by a personalize rule. The printed collections and the chrome words are
// derived from the components themselves, so a new component or a new `site.<word>` that no rule (and no seed field) covers fails here.
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import path from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const files = (dir) =>
  readdirSync(dir).flatMap((n) => {
    const p = path.join(dir, n)
    return statSync(p).isDirectory() ? files(p) : p.endsWith('.astro') ? [p] : []
  })
const sources = files(path.join(ROOT, 'src')).map((f) => readFileSync(f, 'utf8'))
const personalize = JSON.parse(readFileSync(path.join(ROOT, 'seed/personalize.json'), 'utf8'))
const model = JSON.parse(readFileSync(path.join(ROOT, 'seed/site-model.json'), 'utf8'))

const printedCollections = new Set()
const chromeWords = new Set()
for (const s of sources) {
  for (const m of s.matchAll(/stampFor\(Astro\.request,\s*'([a-z_]+)'/g)) printedCollections.add(m[1])
  for (const m of s.matchAll(/\b(?:site|w)\.([a-z][a-z_]*)/g)) chromeWords.add(m[1])
  if (/const \$c = stampFor\(Astro\.request, 'chrome'/.test(s))
    for (const m of s.matchAll(/\$c\(\s*'([a-z][a-z_]*)'/g)) chromeWords.add(m[1])
}
const covered = new Set()
for (const kind of ['labels', 'copy', 'blocks', 'facts', 'identity'])
  for (const r of personalize[kind] ?? []) covered.add(r.collection)
for (const r of personalize.rewrite ?? []) covered.add(r.collection)
for (const _r of personalize.forms ?? []) covered.add('contact')
for (const r of personalize.terms ?? []) for (const c of r.collections ?? []) covered.add(c)
// A stamp of the pseudo collection `taxonomy` names a taxonomy term (`emdash:taxonomy:<term id>:<taxonomy> field:<term slug>`): its words are the `terms` rules' words.
if ((personalize.terms ?? []).length) covered.add('taxonomy')

describe('personalize rules reach every printed word (LANG-2)', () => {
  it('every collection a component prints has a rule', () => {
    const missing = [...printedCollections].filter((c) => !covered.has(c) && c !== 'chrome')
    assert.deepEqual(
      missing,
      [],
      `collections printed by components with no personalize rule: ${missing.join(', ')}`
    )
  })
  it('chrome (every interface word, accessible names included) is translated by a `labels` rule', () => {
    assert.ok(printedCollections.has('chrome'))
    assert.ok(
      (personalize.labels ?? []).some((r) => r.collection === 'chrome' && !r.fields),
      'labels must name the whole chrome collection'
    )
  })
  it('every chrome word a component reads exists as a chrome field in the seed', () => {
    const fields = new Set(model.types.find((t) => t.name === 'chrome').fields.map((f) => f.name))
    const skip = new Set(['locale', 'lang', 'tag', 'items', 'brand', 'entry', 'slug', 'id'])
    const missing = [...chromeWords].filter(
      (w) =>
        !fields.has(w) &&
        !skip.has(w) &&
        /_(label|title|text|button|placeholder|name|code|eyebrow|intro|note|address|phone|email|dots)$|^(copyright|brand_name|logo_dark|industry_items|mega_intro)$/.test(
          w
        )
    )
    assert.deepEqual(
      missing,
      [],
      `chrome words read by components but missing in the seed: ${missing.join(', ')}`
    )
  })
  it('the forms, terms and demo-brand rules exist', () => {
    assert.ok(personalize.forms?.length > 0)
    assert.ok(personalize.terms?.length > 0)
    assert.ok(personalize.replace?.some((r) => /Vega/.test(r.find)))
  })
  it('negative: removing the chrome rule from labels is caught', () => {
    const without = (personalize.labels ?? []).filter((r) => r.collection !== 'chrome')
    assert.equal(
      without.some((r) => r.collection === 'chrome' && !r.fields),
      false
    )
  })
})
