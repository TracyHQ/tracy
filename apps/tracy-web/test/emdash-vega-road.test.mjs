// What /ops judges in the committed files of JA Vega, with the code /ops runs: the Template kit step (the kit reads as approved,
// self-checks 0 or explained by a reason, a logo spot, every gap fixed or accepted with a measurement), the Content coverage
// label rules (R2 to R9 all 0) and the coverage holes (every one carries a reason), and the font reader of the customization
// check (no real font family in the package's own test fixtures). `road-precheck` runs none of these locally.
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { test } from 'node:test'

import { judgeCoverage, judgeLabelRules } from '../src/lib/content-coverage/judge.js'
import { labelRulesOf } from '../../../packages/cms/tracy-quickstart-tools/content-coverage/lib/label-rules.mjs'
import { kitMapOf } from '../src/lib/template-kit/flow-reads.js'
import { templateKitStep } from '../src/lib/template-kit/road-step.js'

const root = new URL('../../../packages/cms/tracy-emdash-theme-vega/', import.meta.url)
const dir = new URL('contracts/0.1.0/', root)
const read = (name) => JSON.parse(readFileSync(new URL(name, dir), 'utf8'))

test('the JA Vega kit passes the Template kit road step as approved, with its logo spot and no open gap', () => {
  const doc = read('template-kit.json')
  assert.ok(doc.site.logoSpots.length >= 1, 'site.logoSpots')
  assert.deepEqual(
    doc.templateGaps.filter((g) => !g.accepted),
    []
  )
  for (const g of doc.templateGaps.filter((x) => x.accepted))
    assert.ok(String(g.accepted.reason ?? '').trim(), `${g.kind}: an accepted gap carries its measurement`)
  assert.equal(doc.checks.linksWithoutLabel, 0)
  let seen = null
  const put = (_step, state, code, params) => {
    seen = { state, code, reason: params?.reason }
  }
  templateKitStep(put, () => undefined, {
    release: {
      platform: 'emdash',
      tag: 'tracy-vega/emdash-0.x',
      assets: [{ name: 'template-kit-tracy-vega-0.1.0.zip' }]
    },
    version: doc.quickstart.version,
    contractId: doc.contract,
    kit: { state: 'ok', doc },
    map: kitMapOf(read('content-map.json'))
  })
  assert.deepEqual(seen, { state: 'done', code: 'kit-approved', reason: undefined })
})

test('the label rules R2 to R9 are 0 on the committed content map and its measured coverage', () => {
  const map = read('content-map.json')
  const res = labelRulesOf({ map })
  assert.equal(res.applies, true)
  for (const id of ['R2', 'R3', 'R4', 'R5', 'R6', 'R7', 'R8', 'R9'])
    assert.equal(res.rules[id].count, 0, `${id}: ${res.rules[id].keys.slice(0, 3).join(' | ')}`)
  const committed = read('content-coverage.json').labelRules.rules
  for (const id of ['R2', 'R3', 'R4', 'R5', 'R6', 'R7', 'R8', 'R9'])
    assert.equal(committed[id].count, 0, `${id} of content-coverage.json`)
  assert.deepEqual(
    Object.entries(committed).filter(([, r]) => r.count > 0),
    []
  )
})

test('the JA Vega kit explains each self-check failure it keeps with a reason', () => {
  const doc = read('template-kit.json')
  for (const [check, n] of Object.entries(doc.checks).filter(([, v]) => typeof v === 'number' && v > 0)) {
    const reasons = (doc.checkAccepts?.[check] ?? []).filter((a) => String(a.reason ?? '').trim())
    assert.ok(reasons.length >= n, `${check}: ${n} failures, ${reasons.length} reasons`)
  }
})

test('a team member, a quote author and a case picture play person or quote roles, never a keep on an illustration', () => {
  const map = read('content-map.json')
  const faces = map.slots.filter(
    (s) => s.type === 'image' && ['avatar', 'avatar-group', 'signature', 'cutout'].includes(s.fit?.kind)
  )
  assert.ok(faces.length > 0)
  for (const s of faces) assert.match(s.role, /^(person|quote|business)\.|^stat\.proof_image$/, s.key)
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

test('the JA Vega coverage file holds no hole the Road would stop on (every hole kept carries a reason)', () => {
  const doc = read('content-coverage.json')
  assert.deepEqual(
    doc.holes.filter((h) => !h.accepted).map((h) => `${h.kind} ${h.value}`),
    []
  )
  assert.equal(judgeCoverage(doc).holds, false)
})

test('the Content coverage judge reads no failing label rule on the JA Vega coverage file', () => {
  const labels = judgeLabelRules(read('content-coverage.json'), { live: false })
  assert.deepEqual(
    labels.failing.map((f) => `${f.rule} ${f.count}: ${f.keys.slice(0, 3).join(' | ')}`),
    []
  )
  assert.equal(labels.state, 'ready')
})
