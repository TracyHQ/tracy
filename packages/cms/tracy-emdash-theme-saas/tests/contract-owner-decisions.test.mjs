// The `match` of an owner-decision exception names exactly the elements its decision covers (reviewer D-3, r23): anchored on both
// ends, no bare word that would match every hero or every tile.
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { test } from 'node:test'

// `qa.contract.json` is a build-repository record: the closed package does not ship it, so there these tests skip with that reason.
const file = new URL('../qa.contract.json', import.meta.url)
const skip = existsSync(file)
  ? false
  : 'qa.contract.json is not part of this package (a closed pack): build-repository-only check'
const contract = skip ? { design: { exceptions: [] } } : JSON.parse(readFileSync(file, 'utf8'))
const decisions = contract.design.exceptions.filter((e) => e.kind.startsWith('owner-decision:'))
const by = (kind) => new RegExp(decisions.find((e) => e.kind === kind).match)

test('every owner-decision exception is anchored and cites its decision', { skip }, () => {
  assert.equal(decisions.length, 3)
  for (const e of decisions) {
    assert.ok(
      e.match.startsWith('^') && e.match.endsWith('$'),
      `${e.kind}: match must be anchored (${e.match})`
    )
    assert.match(e.decision, /content-rules\.md, Owner decisions of 2026-12-05/)
    assert.ok(e.reason)
  }
})

test('brand-mark matches the brand link only', { skip }, () => {
  const re = by('owner-decision:brand-mark')
  assert.ok(re.test('a.k-brand'))
  for (const no of ['div.hero', 'header', 'footer', 'a.k-btn', 'span.k-brand-mark'])
    assert.ok(!re.test(no), no)
})

test('phone-mockups matches the three mock-up frames only, never every hero', { skip }, () => {
  const re = by('owner-decision:phone-mockups')
  for (const yes of ['div.hero-visual', 'div.split-panel', 'div.tile-media']) assert.ok(re.test(yes), yes)
  for (const no of [
    'section.hero',
    'div.hero',
    'div.hero-inner',
    'h1.hero-title',
    'div.terminal',
    'div.tile'
  ])
    assert.ok(!re.test(no), no)
})

test('pixel-differences matches the named elements only', { skip }, () => {
  const re = by('owner-decision:pixel-differences')
  for (const yes of [
    'div.plans',
    'article.plan',
    'p.inc-desc',
    'figure.k-card.t-card.t-card--lg',
    'nav.pager',
    'nav.browse',
    'div.k-card.tile.is-row',
    'svg.tile-spark',
    'h3.fl-stat-title'
  ])
    assert.ok(re.test(yes), yes)
  for (const no of [
    'div.k-card.tile.is-stat',
    'figure.k-card.t-card.t-card--sm',
    'div.plan-extra',
    'h3.fl-row-title',
    'section.pricing',
    'div.search',
    'footer'
  ])
    assert.ok(!re.test(no), no)
})
