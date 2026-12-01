// The site label a demo gets from its business name (`freeLabelFor`): the business's mark before a descriptive tail,
// cut between words when it must be shortened. Dev 29/11/2026 (`Ca-men`, Nha Trang): the name was held, the label was
// made from "Restaurant in Nha Trang" and came out `restaurant-in-nha-tran`.
import assert from 'node:assert/strict'
import { test } from 'node:test'

import * as domain from 'website-opportunities/domain/index.mjs'
import { siteNameOf } from 'website-opportunities/domain/held-name.mjs'
import { freeLabelFor } from '../src/opportunities-build/builds.js'

const config = { siteDomain: 'tracy.test', siteAddressPrefix: '' }
const poolHolding = (held = []) => ({
  query: async (_sql, [like]) => ({
    rows: held.filter((l) => l.startsWith(like.replace(/%$/, ''))).map((label) => ({ label }))
  })
})
const label = (name, held) => freeLabelFor({ pool: poolHolding(held), config, domain, name })

test("a name that is the business's mark plus a tail is labelled by the mark", async () => {
  assert.equal(await label('C\u00e0-m\u00e8n - C\u01a1m c\u00e1 bi\u1ec3n'), 'ca-men')
  assert.equal(await label('C\u00e0-m\u00e8n - C\u01a1m c\u00e1 bi\u1ec3n', ['ca-men']), 'ca-men-2')
  assert.equal(await label('Harbour Sport Club | Padel & Tennis'), 'harbour-sport-club')
  // A mark too short for the create door takes -demo.
  assert.equal(await label('B\u00f2 \u2013 Qu\u00e1n n\u01b0\u1edbng'), 'bo-demo')
})

test('a label that must be shortened is cut between words, never mid-word', async () => {
  assert.equal(await label('Restaurant in Nha Trang'), 'restaurant-in-nha')
  assert.equal(await label('The Very Long Seaside Seafood Kitchen of Nha Trang'), 'the-very-long-seaside')
})

test('the site keeps the business name when its own marks are that name plus a tail', async () => {
  // The name fact on the site (no hold): the site goes by the business name, labelled by its mark.
  const brief = {
    business: { name: 'C\u00e0-m\u00e8n - C\u01a1m c\u00e1 bi\u1ec3n' },
    facts: [{ field: 'name', value: 'C\u00e0-m\u00e8n - C\u01a1m c\u00e1 bi\u1ec3n', onSite: true }]
  }
  assert.equal(siteNameOf(brief), 'C\u00e0-m\u00e8n - C\u01a1m c\u00e1 bi\u1ec3n')
  assert.equal(await label(siteNameOf(brief)), 'ca-men')
})

test('a held name whose own marks all begin with its mark: the site goes by the mark, labelled by it', async () => {
  // Dev 30/11/2026: held for `name-differs-from-own-marks`, labelled `restaurant-in-nha` from the neutral identity.
  const chosen = 'C\u00e0-m\u00e8n - C\u01a1m c\u00e1 bi\u1ec3n'
  const mark = 'C\u00e0-m\u00e8n'
  const logo =
    'C\u00e0 - M\u00e8n Local Bistro Nha Trang +84 3888 06468 G\u1ecfi C\u00e1 Mai C\u01a1m Gia \u0110\u00ecnh'
  // A brief as `brief.mjs` makes it: named by the mark when every name shares it, else by its neutral identity.
  const held = (otherNames, { fact = {}, name = mark, title = null } = {}) => ({
    business: { name },
    facts: [
      {
        field: 'name',
        value: chosen,
        onSite: false,
        decidedBy: 'rule',
        reasons: ['name-differs-from-own-marks'],
        ...fact
      }
    ],
    missing: [{ field: 'name', otherNames: otherNames.map((name) => ({ name, evidence: [] })) }],
    sitemap: [
      {
        slug: 'home',
        seo: {
          title: title ?? (name === mark ? `${mark} | Restaurant in Nha Trang` : 'Restaurant in Nha Trang')
        }
      }
    ]
  })
  assert.equal(siteNameOf(held([logo])), mark)
  assert.equal(await label(siteNameOf(held([logo]))), 'ca-men')
  // Counter-cases: another brand among the names, or the owner's own hold, keep the neutral identity. The stored name
  // is left at the mark, so only those two rules (not the saved-before rule below) can give the neutral identity back.
  const neutral = { title: 'Restaurant in Nha Trang' }
  const otherBrand = held([logo, 'Harbour Hotel'], neutral)
  assert.equal(siteNameOf(otherBrand), 'Restaurant in Nha Trang')
  assert.equal(await label(siteNameOf(otherBrand)), 'restaurant-in-nha')
  const ownerOff = held([logo], { ...neutral, fact: { decidedBy: 'owner' } })
  assert.equal(siteNameOf(ownerOff), 'Restaurant in Nha Trang')
  assert.equal(await label(siteNameOf(ownerOff)), 'restaurant-in-nha')
  // A brief saved before the mark (its business name and SEO title the neutral identity) keeps going by that identity.
  const saved = held([logo], { name: 'Restaurant in Nha Trang' })
  assert.equal(siteNameOf(saved), 'Restaurant in Nha Trang')
  assert.equal(await label(siteNameOf(saved)), 'restaurant-in-nha')
})
