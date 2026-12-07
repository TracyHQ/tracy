/**
 * Slot roles an EmDash theme declares in its `seed/field-map.json` (ADR 0038): once per field, and once per repeater
 * sub-field, so every entry that uses the field gets the role. The shared reader (`contract-slot-roles.js`) reads them
 * before any `slot-roles.json` sidecar.
 *
 * The declaration, all of it optional so a field map without roles keeps working:
 *
 *   top level   "roleVocabularyVersion": "place-content-roles/2" (or "place-content-roles/3", ADR 0040)
 *               "settings": { "title": {role, group}, "tagline": {role, group} }   the two site settings slots
 *               "taxonomyRoles": { "category": {role} }   the words of every term of a taxonomy
 *               "slotRoles": { "<slot key>": {role, group: {kind, name}} }   one entry's slot that holds another fact than
 *                            its field's other entries (a dish description that ends on a price)
 *   a field     { "slug": "price", "type": "string", "role": "package.price", "group": {"kind": "package"} }
 *   a repeater  { "slug": "faq_items", "type": "repeater", "subFields": ["question:string", "answer:text"],
 *                 "group": {"kind": "faq"}, "subRoles": {"question": "faq.question", "answer": "faq.answer"} }
 *
 * `group.kind` is what one card of the field holds (a `GROUP_KINDS` name). A repeater item is one card: its group id is
 * `<collection>.<slug>.<field>.<item index>`. A plain field is one card of its own, `<collection>.<slug>.<name>.0`, where
 * `name` is the field slug unless `group.name` says another card to join (the brand name and the tagline share
 * `identity`). Settings slots use `settings.<field>.<name>.0`. Editorial roles take no group.
 *
 * A theme built by `compile-seed.mjs` writes the other shape, `fields` keyed `<collection>.<field>` (each entry
 * `{source, target, label}`); the same keys (`role`, `group`, `subRoles`) go on that entry, and `normalizeFieldMap`
 * reads it as the shape above, taking the field types and repeater sub-fields from the seed's collections.
 *
 * Fields that hold no copy are exempt from needing a role: links, alt text, identifiers (`isCopylessField`). A version 3
 * field map gives a role to every link, date and rich text too, and its slots carry `customize: "keep"` exactly when the
 * role keeps the template's content (ADR 0040 decision 3).
 */
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import {
  checkContentMapRoles,
  CONTENT_MAP_ROLE_VOCABULARY_VERSIONS,
  customizeOfRole,
  GROUP_KINDS_V3,
  isFactRole,
  isGroupKind,
  isRole,
  ROLE_VOCABULARY_V3,
  slotRolesOfContentMap
} from 'website-opportunities/domain'

const COPY_TYPES = new Set(['string', 'text', 'image'])
/** A field whose words or address a visitor meets: version 3 has a role for each (a link, a date, a rich text). */
const COPY_TYPES_V3 = new Set([...COPY_TYPES, 'portableText', 'datetime'])
/** A link field (`slide_link`, `button_link`, `footer_map_url`): the content map makes it a `url` slot. */
// `link_title` / `link_label` is the words of a link, not its address; `btn_link_2` is an address (`link_?\d*$`).
export const LINK_FIELD =
  /(^|_)(url|href|webpage)\d*$|link_?\d*$|^link$|^link_(?!(?:title|label|text|name|caption)\d*$)/

/**
 * Whether a field of this type needs a role: a picture always does (a name like `img_icon` is no layout setting). In a
 * version 3 field map a link, a date and a rich text do too (label rule R3 asks a role of every URL slot, ADR 0040).
 */
const needsRole = (type, slug, version) => {
  if (version === ROLE_VOCABULARY_V3) {
    if (!COPY_TYPES_V3.has(type)) return false
    if (type === 'image' || type === 'portableText' || type === 'datetime') return true
    return LINK_FIELD.test(slug) || !isCopylessField(slug)
  }
  return COPY_TYPES.has(type) && (type === 'image' || !isCopylessField(slug))
}
const SETTINGS_FIELDS = ['title', 'tagline']

const has = (object, key) => Boolean(object && typeof object === 'object' && Object.hasOwn(object, key))

/**
 * A string or text field that holds no copy of its own: a link (`_url`, `_link`, `btn_link2`, `link_social`), alt text,
 * an identifier or an anchor, or a setting of the template's layout (`view`, `path`, `section_style`, `stats_color`,
 * `button_icon`, `align`, `number_col`, `position` on its own: a `member_position` is a job title and has a role).
 */
export function isCopylessField(slug) {
  return /(^|_)(url|href|alt|id|key|code|anchor|initials|view|path|style|class|color|icon|align|webpage|number_col|number_column)\d*$|link_?\d*$|^link$|^link_(?!(?:title|label|text|name|caption)\d*$)|^(position|collection|entry)$/.test(
    String(slug)
  )
}

function readJson(file) {
  if (!existsSync(file)) return null
  try {
    return JSON.parse(readFileSync(file, 'utf8'))
  } catch {
    return null
  }
}

/** The sub-fields of a repeater as `{name, type}`; the field map writes them `name:type`. */
export function subFieldsOf(field) {
  return (Array.isArray(field?.subFields) ? field.subFields : []).map((raw) => {
    const [name, type] = String(raw).split(':')
    return { name: (name ?? '').trim(), type: (type ?? 'string').trim() }
  })
}

/**
 * Whether a field map declares slot roles at all: a vocabulary version, or a role on any field or sub-field.
 * @param {any} fieldMap
 */
export function fieldMapDeclaresRoles(fieldMap) {
  if (has(fieldMap, 'roleVocabularyVersion')) return true
  if (SETTINGS_FIELDS.some((name) => has(fieldMap?.settings?.[name], 'role'))) return true
  return (fieldMap?.collections ?? []).some((col) =>
    (col?.fields ?? []).some((f) => has(f, 'role') || has(f, 'subRoles'))
  )
}

function declarationProblem(role, group, named, { needsGroup, version }) {
  if (!isRole(role, version)) return `${named} has unknown role ${JSON.stringify(role)}`
  if (!isFactRole(role) || !needsGroup) return null
  if (!isGroupKind(group?.kind, version))
    return `${named} has fact role "${role}" and needs group.kind (one of ${Object.keys(GROUP_KINDS_V3)
      .filter((k) => isGroupKind(k, version))
      .join(', ')})`
  return null
}

/**
 * The contract check of a field map's slot roles. A field map that declares none is not checked (`declared: false`).
 * One that declares roles must name the current vocabulary, give every copy field and copy repeater sub-field a known
 * role, and give every fact role a group kind. Whether the cards the roles make are whole is judged by
 * `checkContentMapRoles` over the slots they expand to (`contentMapOfFieldMap`).
 * @param {any} fieldMap
 * @returns {{declared: boolean, ok: boolean, errors: string[]}}
 */
export function checkFieldMapRoles(fieldMap) {
  if (!fieldMapDeclaresRoles(fieldMap)) return { declared: false, ok: true, errors: [] }
  const errors = []
  const version = fieldMap.roleVocabularyVersion
  if (!CONTENT_MAP_ROLE_VOCABULARY_VERSIONS.includes(version))
    errors.push(
      `roleVocabularyVersion must be one of ${CONTENT_MAP_ROLE_VOCABULARY_VERSIONS.map((v) => `"${v}"`).join(', ')}, got ${JSON.stringify(version)}`
    )
  const known = CONTENT_MAP_ROLE_VOCABULARY_VERSIONS.includes(version) ? version : undefined

  for (const name of SETTINGS_FIELDS) {
    const decl = fieldMap.settings?.[name]
    const named = `settings field "${name}"`
    if (!has(decl, 'role')) errors.push(`${named} has no role`)
    else {
      const problem = declarationProblem(decl.role, decl.group, named, { needsGroup: true, version: known })
      if (problem) errors.push(problem)
    }
  }

  for (const col of fieldMap.collections ?? []) {
    for (const field of col?.fields ?? []) {
      const named = `field "${col.collection}.${field.slug}"`
      if (field.type === 'repeater') {
        const roles = field.subRoles && typeof field.subRoles === 'object' ? field.subRoles : {}
        const subs = subFieldsOf(field)
        for (const sub of subs) {
          const subNamed = `repeater sub-field "${col.collection}.${field.slug}.${sub.name}"`
          if (!has(roles, sub.name)) {
            if (needsRole(sub.type, sub.name, known)) errors.push(`${subNamed} has no role`)
            continue
          }
          const problem = declarationProblem(roles[sub.name], field.group, subNamed, {
            needsGroup: true,
            version: known
          })
          if (problem) errors.push(problem)
        }
        for (const name of Object.keys(roles))
          if (!subs.some((s) => s.name === name))
            errors.push(`${named} has a role for "${name}", which is not one of its sub-fields`)
        continue
      }
      if (!has(field, 'role')) {
        if (needsRole(field.type, field.slug, known)) errors.push(`${named} has no role`)
        continue
      }
      const problem = declarationProblem(field.role, field.group, named, { needsGroup: true, version: known })
      if (problem) errors.push(problem)
    }
  }
  for (const [name, decl] of Object.entries(
    fieldMap.taxonomyRoles && typeof fieldMap.taxonomyRoles === 'object' ? fieldMap.taxonomyRoles : {}
  )) {
    const named = `taxonomy "${name}"`
    if (!has(decl, 'role')) errors.push(`${named} has no role`)
    else {
      const problem = declarationProblem(decl.role, decl.group, named, { needsGroup: true, version: known })
      if (problem) errors.push(problem)
    }
  }
  return { declared: true, ok: errors.length === 0, errors }
}

export const defaultLocaleEntries = (entries, defaultLocale) => {
  if (!Array.isArray(entries)) return []
  const matching = entries.filter((e) => !e?.locale || e.locale === defaultLocale)
  return matching.length > 0 ? matching : entries
}

/** A seed collection field's repeater sub-fields as the `name:type` strings of a field map. */
const subFieldStrings = (field) =>
  (Array.isArray(field?.validation?.subFields) ? field.validation.subFields : []).map(
    (sub) => `${sub?.slug}:${sub?.type ?? 'string'}`
  )

/**
 * A field map in the `collections[].fields[]` shape. The compiled shape (`fields` keyed `<collection>.<field>`) is
 * rebuilt as that shape, field by field, from the seed's collection schema: the field's type and a repeater's
 * sub-fields come from the seed, its `role`, `group` and `subRoles` from the entry. A field map already in the
 * `collections` shape is returned as it is.
 * @param {any} fieldMap
 * @param {any} seed
 */
export function normalizeFieldMap(fieldMap, seed) {
  if (!fieldMap || Array.isArray(fieldMap.collections) || !has(fieldMap, 'fields')) return fieldMap
  const entries = fieldMap.fields && typeof fieldMap.fields === 'object' ? fieldMap.fields : {}
  const collections = []
  for (const col of Array.isArray(seed?.collections) ? seed.collections : []) {
    const fields = []
    for (const field of Array.isArray(col?.fields) ? col.fields : []) {
      const entry = entries[`${col.slug}.${field.slug}`]
      const out = { slug: field.slug, type: field.type }
      if (field.type === 'repeater') out.subFields = subFieldStrings(field)
      for (const key of ['role', 'group', 'subRoles']) if (has(entry, key)) out[key] = entry[key]
      fields.push(out)
    }
    collections.push({ collection: col.slug, fields })
  }
  const { fields: _compiled, ...rest } = fieldMap
  return { ...rest, collections }
}

/**
 * A link with no address, or a list of links written as markup, is no slot (the content map drops it too). Read in a
 * version 3 field map only, where a link has a role; a version 2 one keeps the slots it always had.
 */
const isNoLink = (slug, value) =>
  LINK_FIELD.test(slug) && (!String(value ?? '').trim() || String(value).trim().startsWith('<'))

/** Whether a Portable Text value holds words or a picture: an empty one is no slot. */
const holdsWords = (blocks) =>
  blocks.some(
    (b) =>
      b?._type === 'image' ||
      (typeof b?.caption === 'string' && b.caption.trim()) ||
      (Array.isArray(b?.children) && b.children.some((c) => String(c?.text ?? '').trim()))
  )

/**
 * The seed with the pictures its media map assigns. A theme's seed entries often leave an image field empty: the file is
 * uploaded and written into the field when the site is seeded (`seed/media-map.json`: `targets[].{collection, slug,
 * locale, path}`, `path` a field or `items[<i>].<sub>`). Those fields hold a picture all the same, so the content map and
 * the roles reader see the seed as the seeded site holds it. Only fields of an entry the seed has are filled, and one
 * that already holds a value is left as it is. The seed given is not changed.
 * @param {any} seed
 * @param {any} mediaMap
 */
export function withMediaMapPictures(seed, mediaMap) {
  const items = Array.isArray(mediaMap?.items) ? mediaMap.items : []
  if (!items.length || !seed?.content) return seed
  const locale = seed.defaultLocale ?? 'en'
  const content = {}
  for (const [collection, entries] of Object.entries(seed.content)) {
    content[collection] = Array.isArray(entries)
      ? entries.map((e) => ({ ...e, data: { ...(e?.data ?? {}) } }))
      : entries
  }
  for (const item of items)
    for (const target of item?.targets ?? []) {
      if (target?.locale && target.locale !== locale) continue
      const entry = (Array.isArray(content[target?.collection]) ? content[target.collection] : []).find(
        (e) => e?.slug === target.slug && (!e.locale || e.locale === locale)
      )
      if (!entry) continue
      const m = /^([a-z0-9_]+)(?:\[(\d+)\]\.([a-z0-9_]+))?$/.exec(String(target.path ?? ''))
      if (!m) continue
      const [, field, index, sub] = m
      const file = String(item.file ?? '')
      if (index === undefined) {
        if (!String(entry.data[field] ?? '').trim()) entry.data[field] = file
      } else if (Array.isArray(entry.data[field]) && entry.data[field][Number(index)]) {
        const rows = entry.data[field].map((row) => ({ ...row }))
        if (!String(rows[Number(index)][sub] ?? '').trim()) rows[Number(index)][sub] = file
        entry.data[field] = rows
      }
    }
  return { ...seed, content }
}

/**
 * The content-map view of a field map's roles: one slot per entry field (and per repeater item sub-field) that has a
 * role, keyed the way the slot inventory keys them (`<collection>.<slug>.<field>`, `...<field>[<i>].<sub>`,
 * `settings.<field>`), with the `role` and `group` fields of a content-map slot. Feed it to `checkContentMapRoles` and
 * `slotRolesOfContentMap`: the same checks and the same group plan as a content map's.
 * @param {{seed: any, fieldMap: any}} source
 */
export function contentMapOfFieldMap({ seed, fieldMap }) {
  const slots = []
  const v3 = fieldMap.roleVocabularyVersion === ROLE_VOCABULARY_V3
  /** The entity of each slot (`<collection>.<slug>`), where a slot's own declaration (`slotRoles`) opens its card. */
  const entityOf = new Map()
  /** The card each slot belongs to (a repeater item's), fact role or not: where a fact `slotRoles` gives it stays. */
  const cardOf = new Map()
  const slotOf = (key, role, group, entity = key.split('.').slice(0, 2).join('.')) => {
    const slot = { key, role }
    if (isFactRole(role)) slot.group = group
    if (group?.kind) cardOf.set(key, group)
    // ADR 0040 decision 3: in a version 3 map the role decides keep, and `customize` follows from it.
    if (v3 && customizeOfRole(role)) slot.customize = customizeOfRole(role)
    slots.push(slot)
    entityOf.set(key, entity)
  }
  for (const name of SETTINGS_FIELDS) {
    const decl = fieldMap.settings?.[name]
    if (!has(decl, 'role')) continue
    const cardName = decl.group?.name ?? name
    slotOf(`settings.${name}`, decl.role, {
      id: `settings.${name}.${cardName}.0`,
      item: 0,
      kind: decl.group?.kind
    })
  }

  const defaultLocale = seed?.defaultLocale ?? 'en'
  const fieldsByCollection = new Map(
    (fieldMap.collections ?? []).map((col) => [
      col.collection,
      new Map((col.fields ?? []).map((f) => [f.slug, f]))
    ])
  )
  for (const [collection, rawEntries] of Object.entries(seed?.content ?? {})) {
    const fields = fieldsByCollection.get(collection)
    if (!fields) continue
    for (const entry of defaultLocaleEntries(rawEntries, defaultLocale)) {
      const slug = entry?.slug
      if (!slug) continue
      const scalar = (field, value) => {
        const decl = fields.get(field)
        if (!decl || !has(decl, 'role')) return
        if (Array.isArray(value) ? decl.type !== 'portableText' || !holdsWords(value) : false) return
        // A date or a rich text with nothing in it is no slot of this entry (the content map counts the same way).
        if (decl.type === 'datetime' && !String(value ?? '').trim()) return
        if (v3 && isNoLink(field, value)) return
        const cardName = decl.group?.name ?? field
        slotOf(`${collection}.${slug}.${field}`, decl.role, {
          id: `${collection}.${slug}.${cardName}.0`,
          item: 0,
          kind: decl.group?.kind
        })
      }
      if (typeof entry.title === 'string') scalar('title', entry.title)
      const data = entry?.data && typeof entry.data === 'object' ? entry.data : {}
      for (const [field, value] of Object.entries(data)) {
        const decl = fields.get(field)
        if (!Array.isArray(value) || decl?.type === 'portableText') {
          scalar(field, value)
          continue
        }
        if (decl?.type !== 'repeater' || !decl.subRoles) continue
        value.forEach((item, i) => {
          if (!item || typeof item !== 'object') return
          for (const sub of subFieldsOf(decl)) {
            if (sub.type === 'boolean' || !has(decl.subRoles, sub.name)) continue
            if (v3 && isNoLink(sub.name, item[sub.name])) continue
            slotOf(`${collection}.${slug}.${field}[${i}].${sub.name}`, decl.subRoles[sub.name], {
              id: `${collection}.${slug}.${field}.${i}`,
              item: i,
              kind: decl.group?.kind
            })
          }
        })
      }
    }
  }
  // The words of a taxonomy's terms (a post category, a tag): one role for every term (`taxonomyRoles.<name>.role`).
  const locale = seed?.defaultLocale ?? 'en'
  for (const taxonomy of (Array.isArray(seed?.taxonomies) ? seed.taxonomies : []).filter(
    (t) => !t?.locale || t.locale === locale
  )) {
    const decl = fieldMap.taxonomyRoles?.[taxonomy?.name]
    if (!has(decl, 'role')) continue
    for (const term of taxonomy.terms ?? []) {
      if (!term?.slug) continue
      const key = `taxonomy.${taxonomy.name}.${term.slug}`
      slotOf(key, decl.role, {
        id: `${key}.${decl.group?.name ?? 'term'}.0`,
        item: 0,
        kind: decl.group?.kind
      })
      // The term's description (words a listing page prints under its heading) is a slot of its own: its role is
      // `taxonomyRoles.<name>.descriptionRole`, a paragraph unless the theme says another.
      if (typeof term.description === 'string' && term.description.trim())
        slotOf(
          `${key}.description`,
          decl.descriptionRole ?? 'editorial.paragraph',
          null,
          `taxonomy.${taxonomy.name}`
        )
    }
  }

  // One slot that holds another fact than its field's other entries (a dish description that ends on a price):
  // `slotRoles.<slot key>` gives it its own role. A fact role stays in the slot's card (a repeater item's, whatever role
  // its field gives), or joins the entry's card `group.name` (item 0, kind `group.kind`).
  const errors = []
  for (const [key, decl] of Object.entries(
    fieldMap.slotRoles && typeof fieldMap.slotRoles === 'object' ? fieldMap.slotRoles : {}
  )) {
    const slot = slots.find((x) => x.key === key)
    if (!slot) {
      errors.push(`slotRoles."${key}" names no slot the field map gives a role`)
      continue
    }
    if (!has(decl, 'role')) {
      errors.push(`slotRoles."${key}" has no role`)
      continue
    }
    // A fact role stays in the slot's own card (a repeater item's) unless `group` names another one.
    const group = decl.group?.name
      ? { id: `${entityOf.get(key)}.${decl.group.name}.0`, item: 0, kind: decl.group.kind }
      : (slot.group ?? cardOf.get(key) ?? null)
    if (isFactRole(decl.role) && !group) {
      errors.push(`slotRoles."${key}" has fact role "${decl.role}" and needs group.kind and group.name`)
      continue
    }
    slot.role = decl.role
    delete slot.group
    delete slot.customize
    if (isFactRole(decl.role)) slot.group = group
    if (v3 && customizeOfRole(decl.role)) slot.customize = customizeOfRole(decl.role)
  }
  return {
    roleVocabularyVersion: fieldMap.roleVocabularyVersion,
    slots,
    ...(errors.length ? { errors } : {})
  }
}

/**
 * The roles a theme's field map declares, read from its seed folder.
 * @param {string | null | undefined} seedDir - the theme's `seed/` folder (`seed.json` and `field-map.json` in it)
 * @param {{contract?: string | null}} [about]
 * @returns {{declared: boolean, ok: boolean, errors: string[], doc: any, contentMap: any} | null} null when the folder
 *   has no field map or the field map declares no roles
 */
export function fieldMapRolesOf(seedDir, { contract = null } = {}) {
  if (!seedDir) return null
  const seed = withMediaMapPictures(
    readJson(path.join(seedDir, 'seed.json')),
    readJson(path.join(seedDir, 'media-map.json'))
  )
  const fieldMap = normalizeFieldMap(readJson(path.join(seedDir, 'field-map.json')), seed)
  if (!fieldMap || !fieldMapDeclaresRoles(fieldMap)) return null
  const contentMap = contentMapOfFieldMap({ seed, fieldMap })
  const fieldCheck = checkFieldMapRoles(fieldMap)
  const cardCheck = checkContentMapRoles(contentMap)
  const errors = [
    ...fieldCheck.errors,
    ...(contentMap.errors ?? []),
    ...cardCheck.errors.filter((e) => !fieldCheck.errors.includes(e))
  ]
  return {
    declared: true,
    ok: errors.length === 0,
    errors,
    contentMap,
    doc: slotRolesOfContentMap(contentMap, { contract, cms: 'emdash' })
  }
}
