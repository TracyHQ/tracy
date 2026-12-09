// EmDash themes declare slot roles once per field in seed/field-map.json (ADR 0038, ticket 1804): what they derive to,
// what the contract check says about a field without a role, and where the shared reader takes them from.
import assert from 'node:assert/strict'
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { readSlotRoles } from '../src/lib/contract-slot-roles.js'
import {
  checkFieldMapRoles,
  contentMapOfFieldMap,
  fieldMapRolesOf,
  isCopylessField,
  normalizeFieldMap,
  withMediaMapPictures
} from '../src/lib/emdash-field-map-roles.js'
import { baseHashOf, sha256 } from '../src/lib/slot-roles.js'
import { checkAllSlotRoles } from '../../../scripts/slot-roles/check.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')
const THEME = path.join(ROOT, 'packages/cms/tracy-emdash-theme-base')
const SEED = path.join(THEME, 'seed')
const SIDECAR = JSON.parse(readFileSync(path.join(THEME, 'contracts/0.5.6/slot-roles.json'), 'utf8'))
const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'))
const keyed = (list, key) => Object.fromEntries(list.map((x) => [x[key], x]))

/** A throwaway copy of the theme's seed and contract folders, laid out the way a checkout has them. */
function themeCopy(t) {
  const dir = mkdtempSync(path.join(tmpdir(), 'emdash-field-map-roles-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  cpSync(SEED, path.join(dir, 'seed'), { recursive: true, filter: (src) => !src.includes('/media') })
  cpSync(path.join(THEME, 'contracts/0.5.6'), path.join(dir, 'contracts/0.5.6'), { recursive: true })
  return dir
}

// The sidecar bound three intro paragraphs as one-slot cards (a package card holding only a summary, an event card
// holding only a description). Vocabulary 2 requires a package card to have a name and an event card a title, so the
// field map keeps the same roles in a `claim` card, which asks for none. The slots, roles and card ids are unchanged;
// only the kind of those three cards differs.
const ONE_SLOT_CARDS = [
  'landing.landing.pricing_intro',
  'pricing.pricing.pricing_intro',
  'careers.careers.timeline_intro'
]
const isOneSlotCard = (groupId) => ONE_SLOT_CARDS.some((slot) => groupId === `${slot}.0`)

test('the base theme field map derives the roles its 0.5.6 sidecar declares', () => {
  const derived = fieldMapRolesOf(SEED)
  assert.ok(derived, 'the field map declares roles')
  assert.deepEqual(derived.errors, [])
  assert.equal(derived.ok, true)

  assert.deepEqual(keyed(derived.doc.bindings, 'slotKey'), keyed(SIDECAR.bindings, 'slotKey'))

  const groups = keyed(derived.doc.groups, 'id')
  assert.deepEqual(Object.keys(groups).sort(), SIDECAR.groups.map((g) => g.id).sort())
  for (const group of SIDECAR.groups) {
    const got = groups[group.id]
    assert.equal(got.groupId, group.groupId, group.id)
    assert.equal(got.itemIndex, group.itemIndex, group.id)
    // `requiredRoles` is left out: the sidecar listed the roles it bound, vocabulary 2 takes them from the kind.
    if (isOneSlotCard(group.id)) assert.equal(got.entityKind, 'claim', group.id)
    else {
      assert.equal(got.entityKind, group.entityKind, group.id)
      assert.deepEqual(got.allowedKinds, group.allowedKinds, group.id)
    }
  }
})

test('a field without a role is reported by the check, naming the field', () => {
  const fieldMap = readJson(path.join(SEED, 'field-map.json'))
  assert.deepEqual(checkFieldMapRoles(fieldMap).errors, [])

  const services = fieldMap.collections.find((c) => c.collection === 'services')
  delete services.fields.find((f) => f.slug === 'cta_btn_label').role
  const faq = services.fields.find((f) => f.slug === 'faq_items')
  delete faq.subRoles.answer

  const res = checkFieldMapRoles(fieldMap)
  assert.equal(res.ok, false)
  assert.deepEqual(res.errors.sort(), [
    'field "services.cta_btn_label" has no role',
    'repeater sub-field "services.faq_items.answer" has no role'
  ])
})

test('links, alt text and identifiers need no role; an unknown role or a fact role without a group kind does', () => {
  const res = checkFieldMapRoles({
    roleVocabularyVersion: 'place-content-roles/2',
    settings: {
      title: { role: 'business.name', group: { kind: 'business' } },
      tagline: { role: 'business.tagline', group: { kind: 'business' } }
    },
    collections: [
      {
        collection: 'pages',
        fields: [
          { slug: 'cta_url', type: 'string' },
          { slug: 'image_alt', type: 'string' },
          { slug: 'form_id', type: 'string' },
          { slug: 'sort', type: 'integer' },
          { slug: 'heading', type: 'string', role: 'editorial.shout' },
          { slug: 'price', type: 'string', role: 'package.price' }
        ]
      }
    ]
  })
  assert.deepEqual(res.errors, [
    'field "pages.heading" has unknown role "editorial.shout"',
    'field "pages.price" has fact role "package.price" and needs group.kind (one of ' +
      'business, contact, menu_item, service, package, person, stat_item, step, quote, claim, faq, event, post)'
  ])
})

test('a field map without roles is not checked', () => {
  assert.deepEqual(checkFieldMapRoles({ collections: [{ collection: 'pages', fields: [] }] }), {
    declared: false,
    ok: true,
    errors: []
  })
})

test('the shared reader takes EmDash roles from the field map, before the sidecar beside it', () => {
  const read = readSlotRoles(path.join(THEME, 'contracts/0.5.6'), { cms: 'emdash', template: 'tracy-base' })
  assert.equal(read.source, 'field-map')
  assert.equal(read.state, 'ready')
  assert.equal(read.doc.status, 'checked')
  assert.equal(read.doc.bindings.length, SIDECAR.bindings.length)
  assert.deepEqual(read.gaps, [])
})

test('a field map with broken roles is invalid, with the reason, and never falls back to the sidecar', (t) => {
  const dir = themeCopy(t)
  const file = path.join(dir, 'seed/field-map.json')
  const fieldMap = readJson(file)
  delete fieldMap.collections
    .find((c) => c.collection === 'services')
    .fields.find((f) => f.slug === 'cta_btn_label').role
  writeFileSync(file, JSON.stringify(fieldMap))
  const read = readSlotRoles(path.join(dir, 'contracts/0.5.6'), { cms: 'emdash' })
  assert.equal(read.source, 'field-map')
  assert.equal(read.state, 'invalid')
  assert.deepEqual(read.errors, ['field "services.cta_btn_label" has no role'])
})

test('a field map that declares no roles leaves the sidecar in charge', (t) => {
  const dir = themeCopy(t)
  const file = path.join(dir, 'seed/field-map.json')
  const fieldMap = readJson(file)
  delete fieldMap.roleVocabularyVersion
  delete fieldMap.settings
  for (const col of fieldMap.collections)
    for (const field of col.fields) {
      delete field.role
      delete field.group
      delete field.subRoles
    }
  writeFileSync(file, JSON.stringify(fieldMap))
  // The sidecar is bound to the files it was cut from: bind the copy to the stripped field map.
  const sidecarFile = path.join(dir, 'contracts/0.5.6/slot-roles.json')
  const sidecar = readJson(sidecarFile)
  sidecar.baseFiles['seed/field-map.json'] = sha256(readFileSync(file))
  sidecar.baseHash = baseHashOf(sidecar.baseFiles, Object.keys(sidecar.baseFiles))
  writeFileSync(sidecarFile, JSON.stringify(sidecar))

  const read = readSlotRoles(path.join(dir, 'contracts/0.5.6'), { cms: 'emdash' })
  assert.equal(read.source, 'sidecar')
  assert.equal(read.state, 'ready')
})

test('the contract check judges an EmDash contract by its field map, not by a sidecar cut from older files', () => {
  assert.deepEqual(checkAllSlotRoles(ROOT).errors, [])
})

test('the contract check reports an EmDash field without a role', (t) => {
  const dir = themeCopy(t)
  const file = path.join(dir, 'seed/field-map.json')
  const fieldMap = readJson(file)
  delete fieldMap.collections.find((c) => c.collection === 'home').fields.find((f) => f.slug === 'hero_title')
    .role
  writeFileSync(file, JSON.stringify(fieldMap))
  const res = checkAllSlotRoles(dir, [path.join(dir, 'contracts/0.5.6')])
  assert.equal(res.ok, false)
  assert.match(res.errors.join('\n'), /contracts\/0\.5\.6: field "home\.hero_title" has no role/)
})

// A theme built by compile-seed.mjs (JA Diner, JA Restaurant) keeps its field map as `fields` keyed
// `<collection>.<field>`; the roles go on those entries and the field types come from the seed's collections.
const COMPILED = ['diner', 'restaurant'].map((name) => ({
  name,
  seedDir: path.join(ROOT, `packages/cms/tracy-emdash-theme-${name}/seed`)
}))

for (const { name, seedDir } of COMPILED) {
  test(`the ${name} theme declares every copy field's role in its compiled field map`, () => {
    const derived = fieldMapRolesOf(seedDir)
    assert.ok(derived, 'the compiled field map declares roles')
    assert.deepEqual(derived.errors, [])
    assert.equal(derived.ok, true)
    assert.ok(derived.doc.bindings.length > 100, 'the roles reach the entries of the seed')
  })

  test(`a ${name} compiled field without a role is reported by name`, (t) => {
    const dir = mkdtempSync(path.join(tmpdir(), 'emdash-compiled-roles-'))
    t.after(() => rmSync(dir, { recursive: true, force: true }))
    cpSync(seedDir, path.join(dir, 'seed'), { recursive: true, filter: (src) => !src.includes('/media') })
    const file = path.join(dir, 'seed/field-map.json')
    const fieldMap = readJson(file)
    delete fieldMap.fields['chrome.copyright'].role
    delete fieldMap.fields['menu.items'].subRoles.dish_name
    writeFileSync(file, JSON.stringify(fieldMap))
    const derived = fieldMapRolesOf(path.join(dir, 'seed'))
    assert.equal(derived.ok, false)
    assert.ok(derived.errors.includes('field "chrome.copyright" has no role'), derived.errors.join('; '))
    assert.ok(derived.errors.includes('repeater sub-field "menu.items.dish_name" has no role'))
  })
}

test('a compiled field map without a role anywhere declares none', () => {
  assert.equal(
    normalizeFieldMap(
      { fields: { 'pages.title': { source: 'text', target: 'string' } } },
      { collections: [] }
    ).collections.length,
    0
  )
  assert.equal(
    checkFieldMapRoles(
      normalizeFieldMap(
        { fields: { 'pages.title': { source: 'text', target: 'string' } } },
        { collections: [{ slug: 'pages', fields: [{ slug: 'title', type: 'string' }] }] }
      )
    ).declared,
    false
  )
})

test('layout settings and links of a compiled theme need no role; a member_position does', () => {
  for (const slug of [
    'view',
    'path',
    'section_style',
    'stats_color',
    'button_icon',
    'btn_link2',
    'link_social',
    'position',
    'webpage',
    'entry'
  ])
    assert.equal(isCopylessField(slug), true, slug)
  for (const slug of ['member_position', 'title', 'hp_link_text', 'dish_price'])
    assert.equal(isCopylessField(slug), false, slug)
})

test('a picture needs a role whatever its name: Restaurant img_icon is a food photo, not a layout setting', () => {
  const fieldMap = {
    roleVocabularyVersion: 'place-content-roles/2',
    settings: {
      title: { role: 'business.name', group: { kind: 'business' } },
      tagline: { role: 'business.tagline', group: { kind: 'business' } }
    },
    collections: [
      {
        collection: 'features_intro',
        fields: [
          {
            slug: 'items',
            type: 'repeater',
            subFields: ['img_icon:image', 'button_icon:string'],
            subRoles: {}
          },
          { slug: 'icon', type: 'image' }
        ]
      }
    ]
  }
  assert.deepEqual(checkFieldMapRoles(fieldMap).errors.sort(), [
    'field "features_intro.icon" has no role',
    'repeater sub-field "features_intro.items.img_icon" has no role'
  ])
})

// place-content-roles/3 (ADR 0040), the vocabulary JA Restaurant 1.0.4 and JA Diner 0.1.4 declare: a link, a date and a
// rich text need a role too, a taxonomy's terms take one role, one entry's slot may hold another fact than its field's
// other entries, and `customize: "keep"` follows from the role.
const V3_SEED = {
  defaultLocale: 'en',
  collections: [
    {
      slug: 'menu',
      fields: [
        { slug: 'title', type: 'string' },
        { slug: 'button_link', type: 'string' },
        { slug: 'body', type: 'portableText' },
        { slug: 'icon', type: 'image' },
        {
          slug: 'items',
          type: 'repeater',
          validation: { subFields: [{ slug: 'dish_name' }, { slug: 'dish_description' }] }
        }
      ]
    }
  ],
  content: {
    menu: [
      {
        slug: 'mains',
        data: {
          title: 'Mains',
          button_link: '/book',
          body: [{ _type: 'block', children: [{ _type: 'span', text: 'Cooked to order.' }] }],
          icon: 'leaf.svg',
          items: [
            { dish_name: 'Duck', dish_description: 'with plum' },
            { dish_name: 'Slider', dish_description: 'extra patty $4' }
          ]
        }
      }
    ]
  },
  taxonomies: [{ name: 'tag', terms: [{ slug: 'warm', label: 'Warm' }] }]
}
const v3FieldMap = () => ({
  roleVocabularyVersion: 'place-content-roles/3',
  settings: {
    title: { role: 'business.name', group: { kind: 'business', name: 'identity' } },
    tagline: { role: 'business.tagline', group: { kind: 'business', name: 'identity' } }
  },
  fields: {
    'menu.title': { role: 'editorial.heading' },
    'menu.button_link': { role: 'editorial.navigation_url' },
    'menu.body': { role: 'editorial.paragraph' },
    'menu.icon': { role: 'editorial.item_icon' },
    'menu.items': {
      group: { kind: 'menu_item' },
      subRoles: { dish_name: 'offering.name', dish_description: 'offering.description' }
    }
  },
  taxonomyRoles: { tag: { role: 'editorial.heading' } },
  slotRoles: { 'menu.mains.items[1].dish_description': { role: 'offering.price_note' } }
})

test('a version 3 field map: links, rich texts and terms take roles, one slot its own, keep follows the role', () => {
  const fieldMap = normalizeFieldMap(v3FieldMap(), V3_SEED)
  assert.deepEqual(checkFieldMapRoles(fieldMap).errors, [])
  const { slots, errors } = contentMapOfFieldMap({ seed: V3_SEED, fieldMap })
  assert.equal(errors, undefined)
  const by = Object.fromEntries(slots.map((s) => [s.key, s]))
  assert.equal(by['menu.mains.button_link'].role, 'editorial.navigation_url')
  assert.equal(by['menu.mains.button_link'].customize, 'keep')
  assert.equal(by['menu.mains.icon'].customize, 'keep')
  assert.equal(by['menu.mains.body'].role, 'editorial.paragraph')
  assert.equal(by['menu.mains.title'].customize, undefined)
  assert.equal(by['taxonomy.tag.warm'].role, 'editorial.heading')
  assert.equal(by['menu.mains.items[0].dish_description'].role, 'offering.description')
  assert.deepEqual(
    [by['menu.mains.items[1].dish_description'].role, by['menu.mains.items[1].dish_description'].group.id],
    ['offering.price_note', 'menu.mains.items.1']
  )
})

test('a version 3 field map: a link without a role, or a slot declaration that names no slot, is reported', () => {
  const raw = v3FieldMap()
  delete raw.fields['menu.button_link'].role
  raw.slotRoles['menu.mains.items[7].dish_description'] = { role: 'offering.price_note' }
  const fieldMap = normalizeFieldMap(raw, V3_SEED)
  assert.deepEqual(checkFieldMapRoles(fieldMap).errors, ['field "menu.button_link" has no role'])
  assert.deepEqual(contentMapOfFieldMap({ seed: V3_SEED, fieldMap }).errors, [
    'slotRoles."menu.mains.items[7].dish_description" names no slot the field map gives a role'
  ])
  // Version 2 asks no role of a link.
  assert.deepEqual(
    checkFieldMapRoles({
      ...fieldMap,
      roleVocabularyVersion: 'place-content-roles/2',
      collections: fieldMap.collections.map((c) => ({
        ...c,
        fields: c.fields.filter((f) => f.slug !== 'body' && f.slug !== 'icon')
      }))
    }).errors,
    []
  )
})

test('withMediaMapPictures: the media map fills an empty picture field of an entry the seed has, and nothing else', () => {
  const seed = {
    defaultLocale: 'en',
    content: {
      posts: [
        { slug: 'a', data: { cover: '' } },
        { slug: 'b', data: { cover: 'kept.jpg' } }
      ],
      cards: [{ slug: 'c', data: { items: [{ photo: '' }, { photo: 'own.jpg' }] } }]
    }
  }
  const mediaMap = {
    items: [
      {
        file: 'blog/one.jpg',
        targets: [
          { collection: 'posts', slug: 'a', locale: 'en', path: 'cover' },
          { collection: 'posts', slug: 'b', locale: 'en', path: 'cover' },
          { collection: 'posts', slug: 'missing', locale: 'en', path: 'cover' },
          { collection: 'cards', slug: 'c', locale: 'en', path: 'items[0].photo' },
          { collection: 'cards', slug: 'c', locale: 'en', path: 'items[1].photo' },
          { collection: 'posts', slug: 'a', locale: 'de', path: 'cover' }
        ]
      }
    ]
  }
  const filled = withMediaMapPictures(seed, mediaMap)
  assert.equal(filled.content.posts[0].data.cover, 'blog/one.jpg')
  assert.equal(filled.content.posts[1].data.cover, 'kept.jpg')
  assert.deepEqual(
    filled.content.cards[0].data.items.map((r) => r.photo),
    ['blog/one.jpg', 'own.jpg']
  )
  // the seed given is not changed
  assert.equal(seed.content.posts[0].data.cover, '')
  assert.equal(withMediaMapPictures(seed, null), seed)
})
