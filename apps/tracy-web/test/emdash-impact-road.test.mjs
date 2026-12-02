// What /ops judges in the committed files of JA Impact, with the code /ops runs: the Template kit step (self-checks 0 or
// explained by a reason, every packed 1440 shot has a current look, the content map gives the flow what it reads, the
// approval still covers the image set) and the Content coverage label rules (R2 to R9). `road-precheck` runs neither,
// so a kit with `linksWithoutLabel 6` and a coverage file with `R8 20` reached the Road as CLEAR locally (2026-11-30).
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

import { kitMapOf } from '../src/lib/template-kit/flow-reads.js'
import { judgeCoverage, judgeLabelRules } from '../src/lib/content-coverage/judge.js'
import { templateKitStep } from '../src/lib/template-kit/road-step.js'

const dir = new URL('../../../packages/cms/tracy-emdash-theme-impact/contracts/0.1.0/', import.meta.url)
const read = (name) => JSON.parse(readFileSync(new URL(name, dir), 'utf8'))

test('the JA Impact kit passes the Template kit road step as approved', () => {
  const doc = read('template-kit.json')
  let seen = null
  const put = (_step, state, code, params) => {
    seen = { state, code, reason: params?.reason }
  }
  templateKitStep(put, () => undefined, {
    release: {
      platform: 'emdash',
      tag: 'tracy-impact/emdash-0.x',
      assets: [{ name: 'template-kit-tracy-impact-0.1.0.zip' }]
    },
    version: doc.quickstart.version,
    contractId: doc.contract,
    kit: { state: 'ok', doc },
    map: kitMapOf(read('content-map.json'))
  })
  assert.deepEqual(seen, { state: 'done', code: 'kit-approved', reason: undefined })
})

test('the JA Impact kit explains each self-check failure it keeps with a reason', () => {
  const doc = read('template-kit.json')
  for (const [check, n] of Object.entries(doc.checks).filter(([, v]) => typeof v === 'number' && v > 0)) {
    const reasons = (doc.checkAccepts?.[check] ?? []).filter((a) => String(a.reason ?? '').trim())
    assert.ok(reasons.length >= n, `${check}: ${n} failures, ${reasons.length} reasons`)
  }
})

test('the JA Impact coverage file holds no hole and fails no label rule', () => {
  const doc = read('content-coverage.json')
  assert.equal(judgeCoverage(doc).holds, false)
  const labels = judgeLabelRules(doc, { live: false })
  assert.deepEqual(
    labels.failing.map((f) => `${f.rule} ${f.count}: ${f.keys.slice(0, 3).join(' | ')}`),
    []
  )
  assert.equal(labels.state, 'ready')
})
