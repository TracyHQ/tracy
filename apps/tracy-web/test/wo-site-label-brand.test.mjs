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
