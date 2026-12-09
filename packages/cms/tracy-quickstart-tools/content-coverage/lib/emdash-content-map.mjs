// The content map of an EmDash theme, generated from the theme's own data: `seed/seed.json` (the demo entries and the
// schema of every collection), `seed/field-map.json` (the role of every field, ADR 0038) and `seed/content-api-map.json`
// (which collection has a page of its own). Joomla and WordPress capture their map from a running demo; an EmDash
// theme declares everything in files, so the map is DERIVED, never captured, and `emdash-content-map.mjs --check`
// proves the committed file is what the theme's files say.
//
// The schema is the one the Joomla and WordPress coverage and flow-reads already consume (`entities`, `slots`, `pages`),
// with `target` naming the EmDash field instead of a database column:
//
//   slot    { key, entity, target: {collection, entry, field[, item, sub]}, type, sample, label, role?, group?, customize? }
//           type: text (a string/text field) · image · url (a link field) · richtext (a Portable Text field) · date ·
//           term (a category or tag label, entity `taxonomy.<name>`)
//           key: `<collection>.<entry slug>.<field>`, `...<field>[<i>].<sub>` in a repeater row, `settings.<field>`.
//           The keys, roles and groups of the copy fields are the ones `contentMapOfFieldMap` derives, so the roles the
//           Road to live reads from the field map and from this file are one and the same. In a place-content-roles/3
//           map a link, a date, a rich text and a term have a role too, and `customize: "keep"` follows from the role.
//   entity  { key: "<collection>.<slug>", kind: "entry", identity: {collection, slug} }
//   page    { entity, route, openAs, title, view }: an entry with a public path of its own.
//
// Slot fit (`fit` on a slot, `slotFitVersion`, `fitGroups`) is NOT generated here: the coverage audit measures it on a
// running site and merges it in, and the check below ignores those keys. `--write` carries it over (`carryMeasured`).
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import {
  LINK_FIELD,
  contentMapOfFieldMap,
  defaultLocaleEntries,
  isCopylessField,
  normalizeFieldMap,
  subFieldsOf,
  withMediaMapPictures
} from '../../../../../apps/tracy-web/src/lib/emdash-field-map-roles.js'

export const EMDASH_MAP_SCHEMA = 'tracy-quickstart-content-map/emdash/v1'
/** The keys the audit adds to the map (Slot fit); the currency check does not compare them. */
export const MEASURED_MAP_KEYS = Object.freeze(['slotFitVersion', 'fitGroups'])

const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'))

/** The role, card and keep flag the field map gives a slot (`customize` only in a version 3 map, ADR 0040). */
const declaredOf = (declared) =>
  declared
    ? {
        role: declared.role,
        ...(declared.group ? { group: declared.group } : {}),
        ...(declared.customize ? { customize: declared.customize } : {})
      }
    : {}

/** An address as an HTML attribute value. */
const attr = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;')

/**
 * The words of a Portable Text block. A span a link mark covers is written as the `<a href>` the page prints (as a
 * Joomla ACM field keeps its inline link in the sample), so a reader of the map can tell which words of a paragraph
 * are a link and where it goes; every other span is plain words.
 */
function wordsOfBlock(block) {
  const links = new Map(
    (Array.isArray(block?.markDefs) ? block.markDefs : [])
      .filter((d) => d?._type === 'link' && typeof d.href === 'string' && d.href.trim())
      .map((d) => [d._key, d.href.trim()])
  )
  return (Array.isArray(block?.children) ? block.children : [])
    .map((c) => {
      const text = String(c?.text ?? '')
      const href = (Array.isArray(c?.marks) ? c.marks : []).map((m) => links.get(m)).find(Boolean)
      return href && text.trim() ? `<a href="${attr(href)}">${text}</a>` : text
    })
    .join('')
}

/** The plain words of a Portable Text value. */
function plainOfPortableText(blocks) {
  const out = []
  for (const block of Array.isArray(blocks) ? blocks : []) {
    // A picture block's caption is words a page prints under the picture.
    if (block?._type === 'image' && typeof block.caption === 'string' && block.caption.trim())
      out.push(block.caption.trim())
    // A code block is words a page prints in a `<pre>`: the text of the code, held by the body that holds the block.
    if (block?._type === 'code' && typeof block.code === 'string' && block.code.trim()) {
      out.push(block.code.trim())
      continue
    }
    const text = wordsOfBlock(block)
    if (text.trim()) out.push(text.trim())
  }
  return out.join('\n\n')
}

const sampleOf = (type, value) => {
  if (type === 'portableText') return plainOfPortableText(value)
  if (value === null || value === undefined) return ''
  if (typeof value === 'object') return String(value.src ?? value.url ?? value.id ?? '')
  return String(value)
}

/**
 * Slot type of a collection field, or null when the field is not content a visitor reads (a layout setting, a flag).
 * `source` is what the field map declares a repeater sub-field to be (`fields["<collection>.<field>.<sub>"].source`): `text`
 * or `url` decides the slot type whatever the name looks like.
 * A field NAMED like a layout setting (`dish_extra_class`) is exempt only while the field map gives it no role: a role is
 * the theme's declaration that the field is copy (JA Restaurant prints that field as the "Hot" badge beside a dish).
 */
function slotTypeOf(fieldType, slug, declared = false, source = null) {
  if (fieldType === 'image') return 'image'
  if (fieldType === 'portableText') return 'richtext'
  if (fieldType === 'datetime') return 'date'
  if (fieldType === 'string' || fieldType === 'text') {
    // What the field map declares a repeater sub-field to be wins over what its name looks like.
    if (source === 'text') return 'text'
    if (source === 'url') return 'url'
    if (LINK_FIELD.test(slug)) return 'url'
    return declared || !isCopylessField(slug) ? 'text' : null
  }
  return null
}

const titleCase = (slug) =>
  String(slug)
    .replace(/[_-]+/g, ' ')
    .replace(/^./, (c) => c.toUpperCase())

/**
 * The character limits a theme declares for text slots that no visible box measures (a text used only as an accessible
 * name, a placeholder, a menu label that opens on hover, a slide that is not showing). `seed/slot-limits.json`:
 * `{ "limits": [{ "slot": "<slot key, * for a row number>", "maxCharacters": 15, "from": "how the number was found" }] }`.
 * The number goes on the slot as `maxCharacters` with its `maxCharactersFrom`, which is how a Joomla map carries the
 * length of a database column. A number needs a real source (a field's schema `maxLength` or a box that was measured):
 * a text no page draws in any box (an `aria-label`, the document title) has none and is declared
 * `{ "slot": "...", "nonVisual": true, "from": "where it is used and why no box limits it" }` instead: the slot carries
 * `nonVisual: true` and `nonVisualFrom`, no `maxCharacters`, and the kit does not ask a limit of it. A declaration that matches no text slot is an error: a stale reason cannot sit in the file.
 * @param {any[]} slots changed in place
 * @param {any} file the parsed file, or null
 */
function declareLimits(slots, file) {
  const rules = Array.isArray(file?.limits) ? file.limits : []
  for (const [i, r] of rules.entries()) {
    const at = `slot-limits.json limits[${i}]`
    if (typeof r?.slot !== 'string' || !r.slot) throw new Error(`${at}: slot must be a slot key`)
    const nonVisual = r.nonVisual === true
    if (nonVisual && r.maxCharacters !== undefined)
      throw new Error(`${at} (${r.slot}): a nonVisual slot has no limit; remove maxCharacters`)
    if (!nonVisual && (!Number.isInteger(r.maxCharacters) || r.maxCharacters < 1))
      throw new Error(
        `${at} (${r.slot}): maxCharacters must be a positive whole number (or declare nonVisual: true)`
      )
    if (typeof r.from !== 'string' || !r.from.trim())
      throw new Error(
        `${at} (${r.slot}): from must say ${nonVisual ? 'where the text is used and why no box limits it' : 'how the number was found'}`
      )
    const test = new RegExp(
      `^${r.slot
        .split('*')
        .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
        .join('\\d+')}$`
    )
    const hit = slots.filter((s) => s.type === 'text' && test.test(s.key))
    if (hit.length === 0) throw new Error(`${at}: no text slot is named ${r.slot}`)
    for (const slot of hit) {
      if (nonVisual) {
        delete slot.maxCharacters
        delete slot.maxCharactersFrom
        Object.assign(slot, { nonVisual: true, nonVisualFrom: r.from.trim() })
        continue
      }
      const demo = String(slot.sample ?? '').trim().length
      if (r.maxCharacters < demo)
        throw new Error(
          `${at}: ${slot.key} is ${demo} characters in the demo, over the declared ${r.maxCharacters}`
        )
      Object.assign(slot, {
        maxCharacters: r.maxCharacters,
        maxCharactersFrom: `declared by the theme: ${r.from.trim()}`
      })
    }
  }
}

/**
 * @param {{ seed: any, fieldMap: any, contentApiMap?: any, slotLimits?: any, mediaMap?: any, template: string, version: string }} input
 * @returns {any} the content map
 */
export function emdashContentMapOf({
  seed: rawSeed,
  fieldMap: rawFieldMap,
  contentApiMap = null,
  slotLimits = null,
  mediaMap = null,
  template,
  version
}) {
  // The seed as the seeded site holds it: the pictures the media map assigns to empty image fields are there.
  const seed = withMediaMapPictures(rawSeed, mediaMap)
  const fieldMap = normalizeFieldMap(rawFieldMap, seed)
  const roles = contentMapOfFieldMap({ seed, fieldMap })
  if (roles.errors?.length) throw new Error(`field-map.json: ${roles.errors.join('; ')}`)
  const roleSlots = new Map(roles.slots.map((s) => [s.key, s]))
  const locale = seed?.defaultLocale ?? 'en'
  const slots = []
  const entities = []
  const pages = []

  const push = (key, entity, target, type, sample, label) => {
    // A link with nothing in it is no slot. A link slot takes its role from a version 3 field map
    // (`editorial.navigation_url`, `contact.cta_url`, ...); version 2 has no link role.
    if (type === 'url' && (!sample.trim() || sample.trim().startsWith('<'))) return
    slots.push({ key, entity, target, type, sample, label, ...declaredOf(roleSlots.get(key)) })
  }

  for (const name of ['title', 'tagline']) {
    const declared = roleSlots.get(`settings.${name}`)
    const slot = {
      key: `settings.${name}`,
      entity: 'settings',
      target: { setting: name },
      type: 'text',
      sample: String(seed?.settings?.[name] ?? ''),
      label: name === 'title' ? 'Site title' : 'Tagline'
    }
    Object.assign(slot, declaredOf(declared))
    slots.push(slot)
  }
  entities.push({ key: 'settings', kind: 'settings', identity: {} })

  for (const collection of Array.isArray(seed?.collections) ? seed.collections : []) {
    const api = contentApiMap?.collections?.[collection.slug] ?? null
    for (const entry of defaultLocaleEntries(seed?.content?.[collection.slug], locale)) {
      if (!entry?.slug) continue
      const entityKey = `${collection.slug}.${entry.slug}`
      entities.push({
        key: entityKey,
        kind: 'entry',
        identity: { collection: collection.slug, slug: entry.slug },
        ...(api ? { contentType: api.type } : {})
      })
      const data = entry.data && typeof entry.data === 'object' ? entry.data : {}
      for (const field of collection.fields ?? []) {
        // A field the entry does not carry is no slot of it (the roles reader counts the same way).
        if (!Object.hasOwn(data, field.slug) && !(field.slug === 'title' && typeof entry.title === 'string'))
          continue
        const value = data[field.slug] ?? (field.slug === 'title' ? entry.title : undefined)
        const at = { collection: collection.slug, entry: entry.slug, field: field.slug }
        const label =
          rawFieldMap?.fields?.[`${collection.slug}.${field.slug}`]?.label ??
          field.label ??
          titleCase(field.slug)
        if (field.type === 'repeater') {
          const subs = subFieldsOf({
            subFields: field.validation?.subFields?.map((s) => `${s.slug}:${s.type ?? 'string'}`)
          })
          const rows = Array.isArray(value) ? value : []
          rows.forEach((row, i) => {
            for (const sub of subs) {
              const type = slotTypeOf(
                sub.type,
                sub.name,
                roleSlots.has(`${entityKey}.${field.slug}[${i}].${sub.name}`),
                rawFieldMap?.fields?.[`${collection.slug}.${field.slug}.${sub.name}`]?.source
              )
              if (!type) continue
              push(
                `${entityKey}.${field.slug}[${i}].${sub.name}`,
                entityKey,
                { ...at, item: i, sub: sub.name },
                type,
                sampleOf(sub.type, row?.[sub.name]),
                `${label} ${i + 1} — ${titleCase(sub.name)}`
              )
            }
          })
          continue
        }
        const type = slotTypeOf(field.type, field.slug, roleSlots.has(`${entityKey}.${field.slug}`))
        if (!type) continue
        const key = `${entityKey}.${field.slug}`
        const sample = sampleOf(field.type, value)
        // A prose or date field with nothing in it is no slot of this entry (a page body is built from sections).
        const holdsPicture =
          type === 'richtext' && Array.isArray(value) && value.some((b) => b?._type === 'image')
        if ((type === 'richtext' || type === 'date') && !sample.trim() && !holdsPicture) continue
        push(key, entityKey, at, type, sample, label)
      }
      const route = typeof data.path === 'string' && data.path.startsWith('/') ? data.path : null
      if (route)
        pages.push({
          entity: entityKey,
          route,
          openAs: route,
          title: String(data.title ?? entry.slug),
          view: typeof data.view === 'string' ? data.view : null
        })
    }
  }

  // The terms of each taxonomy (categories, tags) are words a page prints; they are slots of their own, no entry's field.
  for (const taxonomy of (Array.isArray(seed?.taxonomies) ? seed.taxonomies : []).filter(
    (t) => !t?.locale || t.locale === locale
  )) {
    for (const term of taxonomy.terms ?? []) {
      if (!term?.slug) continue
      const entity = `taxonomy.${taxonomy.name}`
      if (!entities.some((e) => e.key === entity))
        entities.push({ key: entity, kind: 'taxonomy', identity: { taxonomy: taxonomy.name } })
      slots.push({
        key: `${entity}.${term.slug}`,
        entity,
        target: { taxonomy: taxonomy.name, term: term.slug },
        type: 'term',
        sample: String(term.label ?? term.slug),
        label: `${taxonomy.labelSingular ?? taxonomy.name}: ${term.label ?? term.slug}`,
        ...declaredOf(roleSlots.get(`${entity}.${term.slug}`))
      })
      // A term's description is words a listing page prints under its heading; a customer edits it with the term.
      if (typeof term.description === 'string' && term.description.trim())
        slots.push({
          key: `${entity}.${term.slug}.description`,
          entity,
          target: { taxonomy: taxonomy.name, term: term.slug, field: 'description' },
          type: 'text',
          sample: term.description,
          label: `${taxonomy.labelSingular ?? taxonomy.name}: ${term.label ?? term.slug} — description`,
          ...declaredOf(roleSlots.get(`${entity}.${term.slug}.description`))
        })
    }
  }

  declareLimits(slots, slotLimits)

  const menus = (Array.isArray(seed?.menus) ? seed.menus : [])
    .filter((m) => !m?.locale || m.locale === locale)
    .map((m) => ({ name: m.name, label: m.label, items: m.items ?? [] }))

  return {
    schemaVersion: EMDASH_MAP_SCHEMA,
    $comment: `Derived from ${template} ${version}: seed/seed.json (entries and field schema), seed/field-map.json (roles) and seed/content-api-map.json. Generated by packages/cms/tracy-quickstart-tools/content-coverage/emdash-content-map.mjs; do not edit by hand.`,
    template,
    version,
    ...(fieldMap.roleVocabularyVersion ? { roleVocabularyVersion: fieldMap.roleVocabularyVersion } : {}),
    entities,
    pages,
    menus,
    slots
  }
}

/** Read a theme folder (`packages/cms/tracy-emdash-theme-*`) and build its map. */
export function emdashContentMapOfTheme(themeDir) {
  const pkg = readJson(join(themeDir, 'package.json'))
  const seedDir = join(themeDir, 'seed')
  const apiFile = join(seedDir, 'content-api-map.json')
  const limitsFile = join(seedDir, 'slot-limits.json')
  const config = existsSync(join(themeDir, 'template.config.json'))
    ? readJson(join(themeDir, 'template.config.json'))
    : {}
  const template = String(
    config.id ?? config.template ?? pkg.name.replace(/^@tracy\/emdash-theme-/, 'tracy-')
  )
  return {
    version: String(pkg.version),
    template,
    map: emdashContentMapOf({
      seed: readJson(join(seedDir, 'seed.json')),
      fieldMap: readJson(join(seedDir, 'field-map.json')),
      contentApiMap: existsSync(apiFile) ? readJson(apiFile) : null,
      slotLimits: existsSync(limitsFile) ? readJson(limitsFile) : null,
      mediaMap: existsSync(join(seedDir, 'media-map.json'))
        ? readJson(join(seedDir, 'media-map.json'))
        : null,
      template,
      version: String(pkg.version)
    })
  }
}

/**
 * A contract file as written to disk: indented JSON with every non-ASCII character written as a \\u escape. The files
 * quote the demo's own words verbatim (a chef named Nunez with an accent, "Entrees" with its accents), and the
 * language policy reads files as text; the escapes keep the bytes ASCII and parse back to the very same words.
 * @param {unknown} value
 */
export const asciiJson = (value) =>
  `${JSON.stringify(value, null, 2).replace(/[\u0080-\uffff]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`)}\n`

/** The map as written to disk. */
export const serializeMap = (map) => asciiJson(map)

/**
 * What the audit measured into the committed map, carried onto a freshly generated one: each slot's `fit` and
 * `customize` by slot key, for a slot whose key, type and sample are unchanged (a slot that changed is measured again);
 * `slotFitVersion` once any slot carried one; and each `fitGroups` entry whose every slot carried its fit.
 * @param {any} previous the committed map, or null
 * @param {any} built the generated map
 * @returns {any} `built` with the measured keys, and the number of slots that kept theirs
 */
export function carryMeasured(previous, built) {
  const before = new Map((previous?.slots ?? []).map((s) => [s.key, s]))
  let kept = 0
  const carried = new Set()
  const slots = (built.slots ?? []).map((slot) => {
    const old = before.get(slot.key)
    if (!old || old.type !== slot.type || old.sample !== slot.sample || !(old.fit || old.customize))
      return slot
    kept++
    carried.add(slot.key)
    return {
      ...slot,
      ...(old.fit ? { fit: old.fit } : {}),
      // The keep flag follows the role (ADR 0040): a slot whose role changed does not keep the old role's flag.
      ...(old.customize && !slot.customize && old.role === slot.role ? { customize: old.customize } : {})
    }
  })
  const out = { ...built, slots }
  if (kept && previous.slotFitVersion) out.slotFitVersion = previous.slotFitVersion
  // A group's slots carry the id of their row (`a.row.0`); `fitGroups` is keyed by the list (`a.row`).
  const inGroup = (id) => slots.filter((s) => String(s.group?.id ?? '').replace(/\.\d+$/, '') === id)
  // A group is kept only when it still has the rows it was measured with: a row removed leaves stale bounds.
  const rowsOf = (id) => new Set(inGroup(id).map((s) => s.group.item)).size
  const whole = (id) =>
    inGroup(id).length > 0 &&
    inGroup(id).every((s) => carried.has(s.key)) &&
    rowsOf(id) === previous.fitGroups[id]?.items
  const groups = Object.entries(previous?.fitGroups ?? {}).filter(([id]) => whole(id))
  if (groups.length) out.fitGroups = Object.fromEntries(groups)
  return { map: out, kept }
}

/**
 * A committed map without what the audit measured into it, so it compares with the generated one: Slot fit, and the
 * keep flag (`customize`) that Slot fit sets on a picture by its measured kind. The generator writes neither.
 */
export function withoutMeasured(map) {
  const out = { ...map }
  for (const key of MEASURED_MAP_KEYS) delete out[key]
  out.slots = (map.slots ?? []).map(({ fit: _fit, customize: _customize, ...slot }) => slot)
  return out
}
