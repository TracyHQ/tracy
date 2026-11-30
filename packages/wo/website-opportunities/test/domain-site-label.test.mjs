import { test } from 'node:test'
import assert from 'node:assert/strict'
import { markPartOf, nextSiteLabel, siteLabelFor } from '../domain/index.mjs'

test('siteLabelFor turns a place name into a site label: no accents, lower case, single hyphens', () => {
  assert.equal(siteLabelFor("Nhan's Kitchen"), 'nhans-kitchen')
  assert.equal(siteLabelFor('Cơm Linh'), 'com-linh')
  assert.equal(siteLabelFor('OTA Playhouse Hội An'), 'ota-playhouse-hoi-an')
  assert.equal(siteLabelFor('Đường Phố – Bún Đậu!!'), 'duong-pho-bun-dau')
  assert.equal(siteLabelFor('  --Café   & Bar--  '), 'cafe-bar')
})

test('siteLabelFor answers "site" for a name with nothing to keep', () => {
  assert.equal(siteLabelFor(''), 'site')
  assert.equal(siteLabelFor('★ ☆ ★'), 'site')
  assert.equal(siteLabelFor(null), 'site')
  assert.equal(siteLabelFor('', { cms: 'wordpress' }), 'site-wp')
})

test('siteLabelFor adds the CMS short name and a suffix when asked', () => {
  assert.equal(siteLabelFor("Nhan's Kitchen", { cms: 'joomla', suffix: 'base' }), 'nhans-kitchen-j-base')
  assert.equal(siteLabelFor("Nhan's Kitchen", { cms: 'wordpress' }), 'nhans-kitchen-wp')
  assert.equal(siteLabelFor("Nhan's Kitchen", { cms: 'emdash', suffix: 'biz' }), 'nhans-kitchen-em-biz')
  assert.equal(siteLabelFor("Nhan's Kitchen", { suffix: 'Biz 2' }), 'nhans-kitchen-biz-2')
  assert.equal(siteLabelFor('Pho', { cms: 'drupal' }), 'pho', 'an unknown CMS adds nothing')
})

test('siteLabelFor keeps room for "-NN": the name part stops at 55, the whole label below 63', () => {
  const long = 'a'.repeat(40) + ' ' + 'b'.repeat(40)
  const plain = siteLabelFor(long)
  // Cut between words, never inside one: the second word does not fit, so it is left out whole.
  assert.equal(plain, 'a'.repeat(40))
  assert.equal(
    siteLabelFor('c'.repeat(80)).length,
    55,
    'one word longer than the room is all there is to cut'
  )
  assert.ok(!plain.endsWith('-'))
  const tailed = siteLabelFor(long, { cms: 'joomla', suffix: 'base' })
  assert.ok(tailed.endsWith('-j-base'))
  assert.ok(`${tailed}-99`.length <= 63, tailed)
  const short = siteLabelFor(long, { cms: 'wordpress', max: 30 })
  assert.ok(short.endsWith('-wp'))
  assert.ok(`${short}-99`.length <= 30, short)
})

test('nextSiteLabel answers the base when free, else the first free -2, -3…', () => {
  assert.equal(nextSiteLabel('pho-ba', new Set()), 'pho-ba')
  assert.equal(nextSiteLabel('pho-ba', new Set(['pho-ba'])), 'pho-ba-2')
  assert.equal(nextSiteLabel('pho-ba', new Set(['pho-ba', 'pho-ba-2', 'pho-ba-4'])), 'pho-ba-3')
})

test('a label that must be shortened is cut at a word boundary, never mid-word', () => {
  // Dev 29/11/2026: "Restaurant in Nha Trang" under the create door's 30 became restaurant-in-nha-tran.
  assert.equal(siteLabelFor('Restaurant in Nha Trang', { max: 30 }), 'restaurant-in-nha')
  assert.equal(
    siteLabelFor('C\u00e0-m\u00e8n - C\u01a1m c\u00e1 bi\u1ec3n Nha Trang', { max: 30 }),
    'ca-men-com-ca-bien-nha'
  )
  assert.equal(siteLabelFor('Short name', { max: 30 }), 'short-name')
})

test("markPartOf: the business's mark before a descriptive tail, else null", () => {
  assert.equal(markPartOf('C\u00e0-m\u00e8n - C\u01a1m c\u00e1 bi\u1ec3n'), 'C\u00e0-m\u00e8n')
  assert.equal(markPartOf('Harbour | Sport Club'), 'Harbour')
  assert.equal(markPartOf('Pho 24 – Nguyen Hue'), 'Pho 24')
  assert.equal(markPartOf('Levain: Bakery and Caf\u00e9'), 'Levain')
  // A hyphen inside a word, a time or no separator at all is no tail.
  assert.equal(markPartOf('C\u00e0-m\u00e8n'), null)
  assert.equal(markPartOf('Open 10:30 Bar'), null)
  assert.equal(markPartOf('Restaurant in Nha Trang'), null)
  assert.equal(markPartOf(' - Tail only'), null)
  assert.equal(markPartOf(null), null)
})
