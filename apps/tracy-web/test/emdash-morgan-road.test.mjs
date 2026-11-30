// What the Road to live found on the dev release of JA Morgan EmDash 0.1.0, judged on the committed files: the Template kit
// step reads the kit as approved, the label rules R5 and R8 show 0, the kit's logo spot and sparse-row gaps are settled, and
// the font reader of the customization check finds no real font family in the package's own test fixtures.
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { test } from 'node:test'

import { judgeCoverage } from '../src/lib/content-coverage/judge.js'
import { labelRulesOf } from '../../../packages/cms/tracy-quickstart-tools/content-coverage/lib/label-rules.mjs'
import { kitMapOf } from '../src/lib/template-kit/flow-reads.js'
import { templateKitStep } from '../src/lib/template-kit/road-step.js'

const root = new URL('../../../packages/cms/tracy-emdash-theme-morgan/', import.meta.url)
const dir = new URL('contracts/0.1.0/', root)
const read = (name) => JSON.parse(readFileSync(new URL(name, dir), 'utf8'))

test('the JA Morgan kit passes the Template kit road step as approved, with its logo spot and no open gap', () => {
  const doc = read('template-kit.json')
  assert.ok(doc.site.logoSpots.length >= 1, 'site.logoSpots')
  assert.deepEqual(
    doc.templateGaps.filter((g) => !g.accepted),
    []
  )
  for (const g of doc.templateGaps.filter((x) => x.kind === 'sparse-row-left-packed'))
    assert.match(g.accepted.reason, /design source packs a short last row to the left the same way/)
  let seen = null
  const put = (_step, state, code, params) => {
    seen = { state, code, reason: params?.reason }
  }
  templateKitStep(put, () => undefined, {
    release: {
      platform: 'emdash',
      tag: 'tracy-morgan/emdash-0.x',
      assets: [{ name: 'template-kit-tracy-morgan-0.1.0.zip' }]
    },
    version: doc.quickstart.version,
    contractId: doc.contract,
    kit: { state: 'ok', doc },
    map: kitMapOf(read('content-map.json'))
  })
  assert.deepEqual(seen, { state: 'done', code: 'kit-approved', reason: undefined })
})

test('the label rules R5 and R8 are 0 on the committed content map and its measured coverage', () => {
  const map = read('content-map.json')
  const res = labelRulesOf({ map })
  assert.equal(res.applies, true)
  assert.equal(res.rules.R5.count, 0, res.rules.R5.keys.join(' '))
  const committed = read('content-coverage.json').labelRules.rules
  for (const id of ['R5', 'R8']) assert.equal(committed[id].count, 0, `${id} of content-coverage.json`)
  assert.deepEqual(
    Object.entries(committed).filter(([, r]) => r.count > 0),
    []
  )
})

test('a team member, a quote author and a case picture play person or quote roles, never a keep on an illustration', () => {
  const map = read('content-map.json')
  const faces = map.slots.filter(
    (s) => s.type === 'image' && ['avatar', 'avatar-group', 'signature', 'cutout'].includes(s.fit?.kind)
  )
  assert.ok(faces.length > 0)
  for (const s of faces) assert.match(s.role, /^(person|quote|business)\./, s.key)
})

test('no .mjs file of the package names a real Google Fonts family (the customization font reader scans every .mjs)', () => {
  const found = []
  const walk = (d) => {
    for (const f of readdirSync(d, { withFileTypes: true })) {
      if (f.name === 'node_modules' || f.name === 'source' || f.name === 'dist' || f.name === '.astro')
        continue
      const p = new URL(f.name + (f.isDirectory() ? '/' : ''), d)
      if (f.isDirectory()) walk(p)
      else if (f.name.endsWith('.mjs'))
        for (const m of readFileSync(p, 'utf8').matchAll(
          /fonts\.googleapis\.com\/css2?\?family=([^&'"`\s:]+)/g
        ))
          found.push(m[1])
    }
  }
  walk(root)
  assert.deepEqual([...new Set(found)].sort(), ['Samplefont', 'Samplesans'])
})

test('the JA Morgan coverage file holds no hole the Road would stop on (every hole kept carries a reason)', () => {
  const doc = read('content-coverage.json')
  assert.deepEqual(
    doc.holes.filter((h) => !h.accepted).map((h) => `${h.kind} ${h.value}`),
    []
  )
  assert.equal(judgeCoverage(doc).holds, false)
})
