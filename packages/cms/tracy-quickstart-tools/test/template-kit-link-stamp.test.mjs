// A link's label slot found from the field the template stamped on it, when two slots print the same words, and a
// link to a taxonomy term explained by its stamp whatever its address. A link with no stamp, or a stamp naming a slot
// with other words, behaves as before. Fabricated EmDash site.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { listLabelSlots } from '../template-kit/lib/coverage-gate.mjs'
import { fixedLinkLabels, linkLabelChecks } from '../template-kit/lib/link-label-reasons.mjs'
import { linkLabelSlots, linksWithoutLabelSlot } from '../template-kit/lib/link-label-slots.mjs'
import { stampLinks } from '../template-kit/lib/link-stamps.mjs'

const text = (field, sample, entity = 'chrome.site') => ({
  key: `${entity}.${field}`,
  entity,
  type: 'text',
  target: { field },
  role: 'editorial.paragraph',
  sample
})
const MAP = {
  slots: [
    text('helpline_cta', 'Get a quote'),
    text('hero_cta', 'Get a quote', 'pages.events'),
    text('other_cta', 'Book now', 'pages.events'),
    {
      key: 'taxonomy.category.blogs',
      entity: 'taxonomy.category',
      type: 'term',
      target: { taxonomy: 'category', term: 'blogs' },
      sample: 'Blogs'
    }
  ],
  linkStamps: {}
}
const stampOf = (field, collection = 'chrome', slug = 'site') => [{ collection, slug, kind: 'field', field }]

const kitOf = (links) => ({
  pages: [{ id: 'page-home', path: '/', blocks: ['block-1'] }],
  blocks: [
    {
      id: 'block-1',
      source: { entity: 'pages.home', contains: [] },
      slots: [],
      links
    }
  ],
  errors: []
})
const link = (extra = {}) => ({ id: 'block-1.link-1', label: 'Get a quote', target: '/contact', ...extra })
const settle = (kit, map = MAP) => {
  stampLinks(kit, map)
  linkLabelSlots(kit, map)
  listLabelSlots(kit, map)
  fixedLinkLabels(kit)
  return linkLabelChecks({ kit, errors: kit.errors })
}
const withStamps = (...links) => ({ ...MAP, linkStamps: { '/': links } })

test('two slots print the same words and the link is stamped with one of them: it names that slot', () => {
  const kit = kitOf([link()])
  const wrong = settle(
    kit,
    withStamps({ label: 'Get a quote', href: '/contact', stamps: stampOf('helpline_cta') })
  )
  assert.equal(wrong, 0)
  assert.equal(kit.blocks[0].links[0].labelId, 'chrome.site.helpline_cta')
  assert.deepEqual(kit.blocks[0].links[0].stamp, { slots: ['chrome.site.helpline_cta'] })
})

test('the same words with no stamp still name no slot and fail the check', () => {
  const kit = kitOf([link()])
  assert.equal(settle(kit), 1)
  assert.equal(kit.blocks[0].links[0].labelId, undefined)
  assert.equal(kit.blocks[0].links[0].stamp, undefined)
  assert.equal(linksWithoutLabelSlot({ kit, map: MAP, fail: () => assert.fail('no slot is named') }), 0)
})

test('a stamp naming a slot with other words does not hide the mismatch', () => {
  const kit = kitOf([link()])
  const wrong = settle(
    kit,
    withStamps({ label: 'Get a quote', href: '/contact', stamps: stampOf('other_cta', 'pages', 'events') })
  )
  assert.equal(wrong, 1)
  assert.equal(kit.blocks[0].links[0].labelId, undefined)
})

test('a stamp of another address or other words is no stamp of this link', () => {
  const kit = kitOf([link()])
  const wrong = settle(
    kit,
    withStamps(
      { label: 'Get a quote', href: '/elsewhere', stamps: stampOf('helpline_cta') },
      { label: 'Call us', href: '/contact', stamps: stampOf('helpline_cta') }
    )
  )
  assert.equal(wrong, 1)
})

test('a link to /category-blog stamped as the term whose name it shows is a taxonomy term; unstamped it fails', () => {
  const blogs = { id: 'block-1.link-1', label: 'Blogs', target: '/category-blog' }
  const stamped = kitOf([{ ...blogs }])
  const stamps = [{ collection: 'taxonomy', slug: 'category', kind: 'field', field: 'blogs' }]
  assert.equal(settle(stamped, withStamps({ label: 'Blogs', href: '/category-blog', stamps })), 0)
  assert.equal(stamped.blocks[0].links[0].fixedLabel.rule, 'taxonomy-term')
  assert.equal(stamped.blocks[0].links[0].labelId, undefined)
  const bare = kitOf([{ ...blogs }])
  assert.equal(settle(bare), 1)
  assert.equal(bare.blocks[0].links[0].fixedLabel, undefined)
})

test('a term stamp whose term has other words than the link explains nothing', () => {
  const kit = kitOf([{ id: 'block-1.link-1', label: 'News', target: '/category-blog' }])
  const stamps = [{ collection: 'taxonomy', slug: 'category', kind: 'field', field: 'blogs' }]
  assert.equal(settle(kit, withStamps({ label: 'News', href: '/category-blog', stamps })), 1)
})

// The Impact failure: the same words and address on a header, a call-to-action band and a footer, each stamped by its
// own field. Each keeps its own slot; the stamp is asked only where the words and the block leave none.
const PHONE = '1 800 458 56 97'
const phone = (entity, field) => ({
  key: `${entity}.${field}`,
  entity,
  type: 'text',
  target: { field },
  role: 'editorial.paragraph',
  sample: PHONE
})
const stampedPage = {
  slots: [
    phone('cta.helpline', 'cta_highlight'),
    phone('footer.contact', 'title'),
    phone('contact.contact', 'phone'),
    phone('contact.top', 'title')
  ],
  linkStamps: {
    '/': [
      {
        label: PHONE,
        href: 'tel:18004585697',
        stamps: [{ collection: 'contact', slug: 'top', field: 'title' }]
      },
      {
        label: PHONE,
        href: 'tel:18004585697',
        stamps: [{ collection: 'cta', slug: 'helpline', field: 'cta_highlight' }]
      },
      {
        label: PHONE,
        href: 'tel:18004585697',
        stamps: [{ collection: 'footer', slug: 'contact', field: 'title' }]
      }
    ]
  }
}
const tel = (id) => ({ id, label: PHONE, target: 'tel:18004585697' })
const pageKit = () => ({
  pages: [{ id: 'page-home', path: '/', blocks: { 1440: ['header', 'block-cta', 'footer'] } }],
  blocks: [
    {
      id: 'header',
      source: { entity: 'contact.top', contains: [] },
      slots: [],
      links: [tel('header.link-1')]
    },
    {
      id: 'block-cta',
      source: { entity: 'cta.helpline', contains: [] },
      slots: [],
      links: [tel('cta.link-1')]
    },
    {
      id: 'footer',
      source: { entity: 'footer.contact', contains: [] },
      slots: [],
      links: [tel('footer.link-1')]
    }
  ],
  errors: []
})

test('links of one words and address take each its own stamp, and a link the words already resolve keeps its slot', () => {
  const kit = pageKit()
  const wrong = settle(kit, stampedPage)
  assert.equal(wrong, 0)
  const [header, cta, footer] = kit.blocks.map((b) => b.links[0])
  assert.equal(header.labelId, 'contact.top.title')
  assert.equal(cta.labelId, 'cta.helpline.cta_highlight')
  assert.equal(footer.labelId, 'footer.contact.title')
  assert.deepEqual(cta.stamp, { slots: ['cta.helpline.cta_highlight'] })
  assert.deepEqual(footer.stamp, { slots: ['footer.contact.title'] })
})

test('a link the words resolve keeps its slot even when its stamp names another slot of the same words', () => {
  const kit = pageKit()
  const map = structuredClone(stampedPage)
  map.linkStamps['/'][2].stamps = [{ collection: 'contact', slug: 'contact', field: 'phone' }]
  settle(kit, map)
  assert.equal(kit.blocks[2].links[0].labelId, 'footer.contact.title')
})

test('the stamp of a link with the same words that is not in the block is never borrowed', () => {
  const kit = pageKit()
  kit.blocks[1].source = { entity: 'unrelated', contains: [] }
  const map = structuredClone(stampedPage)
  map.linkStamps['/'][1].stamps = []
  const wrong = settle(kit, map)
  assert.equal(kit.blocks[1].links[0].stamp, undefined)
  assert.equal(wrong, 1)
})
