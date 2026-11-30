// The Road to live pre-check of the first release (TCQR ABOUT-2, LANG-2, PAGE-5, PAGE-8; TDSR DEF-1): the
// package's own copy of what those rules read, so a later change cannot bring a finding back unseen.
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

import { chromeLabelsOf, isLabelText } from '../tools/personalize.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const read = (p) => readFileSync(path.join(ROOT, p), 'utf8')
const seed = JSON.parse(read('seed/seed.json'))
const model = JSON.parse(read('seed/site-model.json'))
const map = JSON.parse(read('seed/personalize.json'))
const defaults = (collection) =>
  (seed.content[collection] ?? []).filter((e) => (e.locale ?? seed.defaultLocale) === seed.defaultLocale)

const hashLinks = (value, found = []) => {
  if (Array.isArray(value)) for (const v of value) hashLinks(v, found)
  else if (value && typeof value === 'object')
    for (const [k, v] of Object.entries(value)) {
      if (k === 'link' && v === '#') found.push(k)
      else hashLinks(v, found)
    }
  return found
}

const styles = () => {
  const css = []
  const walk = (dir) => {
    for (const f of readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
      if (f.isDirectory()) walk(path.join(dir, f.name))
      else if (f.name.endsWith('.css')) css.push(read(path.join(dir, f.name)))
    }
  }
  walk('src/styles')
  return css.join('\n')
}

test('PAGE-5: no link field of the seed or the site model is a #', () => {
  assert.equal(hashLinks(seed).length, 0)
  assert.equal(hashLinks(model).length, 0)
})

test('LANG-2: personalize labels names every collection that has an interface-word field', () => {
  const words = /_(?:label|title|text|button|placeholder|heading|caption)$/i
  const named = new Set(map.labels.map((l) => l.collection))
  for (const [collection, rows] of Object.entries(seed.content)) {
    const own = rows.filter((r) => (r.locale ?? seed.defaultLocale) === seed.defaultLocale)
    const has = own.some((r) => Object.keys(r.data ?? {}).some((k) => words.test(k)))
    if (has) assert.ok(named.has(collection), `${collection} has interface words and no labels rule`)
  }
})

/**
 * The interface words the components print from the collections a `labels` rule names, that the tool would not translate:
 * a short text field of the seed, printed as `<entry>.<field>` or named as an edit attribute, that no copy, facts, identity or rewrite rule writes, whose
 * key is not an enumeration or a name, and that `chromeLabelsOf` (the tool's own reading of the rules) does not offer.
 */
// No known gap: every interface word a component prints from a labels collection is offered to the tool.
const KNOWN_GAPS = /^$^/

function untranslatedInterfaceWords(labelsMap) {
  const enumeration =
    /^_|(?:^|_)(?:id|key|code|handle|show|brand|name|layout|variant|state|status|style|color|colour|type|columns|col|number|auto|time|size|align|platform|network|mark|icon|logo|image|img|slug)(?:_|$)/i
  const code = []
  const walk = (dir) => {
    for (const f of readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
      if (f.isDirectory()) walk(path.join(dir, f.name))
      else if (/\.(astro|ts)$/.test(f.name)) code.push(read(path.join(dir, f.name)))
    }
  }
  walk('src')
  const components = code.join('\n')
  const seedEntries = Object.entries(seed.content).flatMap(([collection, rows]) =>
    rows.map((r) => ({
      collection,
      slug: r.slug,
      locale: r.locale ?? seed.defaultLocale,
      data: r.data ?? {}
    }))
  )
  const offered = new Set(
    chromeLabelsOf({ map: labelsMap, seedEntries, locale: seed.defaultLocale, patches: new Map() }).map(
      (l) => l.id
    )
  )
  const owned = (collection, slug, field) =>
    [...map.copy, ...map.facts, ...(map.identity ?? [])].some(
      (r) => r.collection === collection && (r.slug === undefined || r.slug === slug) && r.field === field
    ) ||
    (map.rewrite ?? []).some(
      (r) =>
        r.collection === collection &&
        (!Array.isArray(r.slugs) || r.slugs.includes(slug)) &&
        ((r.fields ?? []).includes(field) || r.body === field || field in (r.lists ?? {}))
    )
  const missing = []
  for (const rule of labelsMap.labels) {
    for (const entry of defaults(rule.collection)) {
      for (const [field, value] of Object.entries(entry.data ?? {})) {
        if (Array.isArray(value)) {
          // the rows of a list: a short text property printed by a component, written by no rule, that the tool does not offer
          value.forEach((row, i) => {
            if (!row || typeof row !== 'object' || owned(rule.collection, entry.slug, field)) return
            for (const [prop, text] of Object.entries(row)) {
              if (
                typeof text !== 'string' ||
                text.length > 120 ||
                !isLabelText(text) ||
                enumeration.test(prop)
              )
                continue
              if (!new RegExp(`[.'"]${prop}\\b`).test(components)) continue
              const id = `${rule.collection}/${entry.slug}.${field}[].${prop}`
              if (
                !offered.has(`${rule.collection}/${entry.slug}.${field}.${i}.${prop}`) &&
                !KNOWN_GAPS.test(id)
              )
                missing.push(`${id} ("${text.slice(0, 24)}")`)
            }
          })
          continue
        }
        if (typeof value !== 'string' || value.trim() === '' || value.length > 120 || !isLabelText(value))
          continue
        if (/\.(jpe?g|png|webp|svg)$/i.test(value) || value.startsWith('images/')) continue
        // `title` is the entry's name in the admin; the blocks that print it are listed in the test below
        if (field === 'title' || enumeration.test(field)) continue
        if (!new RegExp(`[.'"]${field}\\b`).test(components)) continue
        if (owned(rule.collection, entry.slug, field)) continue
        if (!offered.has(`${rule.collection}/${entry.slug}.${field}`))
          missing.push(`${rule.collection}/${entry.slug}.${field} ("${value.slice(0, 24)}")`)
      }
    }
  }
  return missing
}

test('LANG-2: every interface word the components print from a labels collection is one the tool translates', () => {
  // The booking dialog kept "Book Table" in English once (book_btn missing from the rule) and the footer's
  // "Privacy Policy" another time (a key ending in _link is read as an address): both are read from the tool itself.
  assert.deepEqual(untranslatedInterfaceWords(map), [])
})

// What the components print, collection by collection. A component says which collection it reads with `stampFor(request,
// '<collection>', …)`; the variables `entry` (the stamped collection), `site` (chrome), `c` (contact), `page` and `p`
// (pages) and `post` and `a` (posts) name the entry a field is read from, and an edit attribute `$x('<field>')` names the
// field it makes editable. Any reference counts: visible text, aria-label, aria-labelledby target, alt, title, sr-only.
const SECTION_COLLECTIONS = ['features_intro', 'testimonials', 'teams', 'clients', 'accordion', 'slideshow']
const ENTRY_VARIABLES = {
  site: 'chrome',
  'chrome.site': 'chrome',
  c: 'contact',
  page: 'pages',
  p: 'pages',
  pageEntry: 'pages',
  post: 'posts',
  a: 'posts'
}
function printedFields() {
  const printed = new Map()
  const add = (collection, field, file) => {
    if (!printed.has(collection)) printed.set(collection, new Map())
    printed.get(collection).set(field, file)
  }
  const files = []
  const walk = (dir) => {
    for (const f of readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
      if (f.isDirectory()) walk(path.join(dir, f.name))
      else if (/\.(astro|ts)$/.test(f.name))
        files.push([path.join(dir, f.name), read(path.join(dir, f.name))])
    }
  }
  walk('src')
  for (const [file, text] of files) {
    const stamped = [...text.matchAll(/stampFor\([^,]+,\s*'([a-z_]+)'/g)].map((m) => m[1])
    const own = file.endsWith('SectionHead.astro')
      ? SECTION_COLLECTIONS
      : stamped.filter((s) => !['pages', 'chrome', 'posts', 'contact'].includes(s))
    for (const m of text.matchAll(/\b(entry|chrome\.site|site|c|page|p|post|a)\.([a-z_][a-z0-9_]*)\b/g)) {
      if (m[1] === 'entry') for (const collection of own) add(collection, m[2], file)
      else add(ENTRY_VARIABLES[m[1]], m[2], file)
    }
    for (const m of text.matchAll(/\$[a-zA-Z]+\('([a-z_][a-z0-9_]*)'\)/g))
      for (const collection of own.length > 0 ? own : stamped) add(collection, m[1], file)
  }
  return printed
}

// Not interface words: switches, numbers, pictures, names and dates. (An address is no word by its value, never by its key:
// `hp_link_text` is words although its key says link.)
const NOT_WORDS =
  /^_|(?:^|_)(?:id|key|code|handle|show|brand|name|layout|variant|state|status|style|color|colour|type|columns|col|number|auto|time|size|align|platform|network|mark|icon|logo|image|img|slug|video|date|created|cover|background|avatar)(?:_|$)/i

// Printed on a page and written by no personalize rule: decided and listed in DECISIONS.md D48 (the demo post tags) and
// the author names of the demo posts (names of people, not interface words).
const PRINTED_AND_KEPT = ['posts.author', 'posts.tags']

/** The (collection.field) pairs a component prints that no personalize rule or keptText entry covers. */
function uncoveredPrintedFields(rules) {
  const entries = Object.entries(seed.content).flatMap(([collection, rows]) =>
    rows.map((r) => ({
      collection,
      slug: r.slug,
      locale: r.locale ?? seed.defaultLocale,
      data: r.data ?? {}
    }))
  )
  const offered = new Set(
    chromeLabelsOf({ map: rules, seedEntries: entries, locale: seed.defaultLocale, patches: new Map() }).map(
      (l) => l.id
    )
  )
  const covered = (collection, field) =>
    [...offered].some((id) => id.startsWith(`${collection}/`) && id.split('.')[1] === field) ||
    [...rules.copy, ...rules.facts, ...(rules.identity ?? []), ...(rules.blocks ?? [])].some(
      (r) => r.collection === collection && r.field === field
    ) ||
    (rules.rewrite ?? []).some(
      (r) =>
        r.collection === collection &&
        ((r.fields ?? []).includes(field) || r.body === field || field in (r.lists ?? {}))
    ) ||
    rules.keptText.some((id) => id.startsWith(`${collection}/`) && id.endsWith(`.${field}`))
  const out = []
  for (const [collection, fields] of printedFields()) {
    const rows = entries.filter((e) => e.collection === collection && e.locale === seed.defaultLocale)
    for (const [field, file] of fields) {
      const words = rows.some((r) => {
        const v = r.data[field]
        return (
          typeof v === 'string' &&
          v.length <= 120 &&
          isLabelText(v) &&
          !/\.(jpe?g|png|webp|svg)$|^images\//.test(v)
        )
      })
      if (!words || NOT_WORDS.test(field) || PRINTED_AND_KEPT.includes(`${collection}.${field}`)) continue
      if (!covered(collection, field)) out.push(`${collection}.${field} (printed by ${file})`)
    }
  }
  return out
}

test('LANG-2: every text a component prints (visible or as an accessible name) is covered by a personalize rule or a keptText entry', () => {
  assert.deepEqual(uncoveredPrintedFields(map), [])
})

test('LANG-2: the derivation finds what is missing (a field of each rule is taken out in turn)', () => {
  const without = (collection, field) => ({
    ...map,
    labels: map.labels.map((l) =>
      l.collection === collection && l.fields ? { ...l, fields: l.fields.filter((f) => f !== field) } : l
    )
  })
  for (const [collection, field] of [
    ['features_intro', 'btn_title'],
    ['features_intro', 'section_label'],
    ['testimonials', 'btn_title'],
    ['teams', 'more_cta'],
    ['footer_links', 'label'],
    ['masthead', 'title'],
    ['pages', 'title']
  ])
    assert.ok(
      uncoveredPrintedFields(without(collection, field)).some((m) => m.startsWith(`${collection}.${field} `)),
      `${collection}.${field} out of its rule is not found`
    )
})

test('ABOUT-2: every keptText id names a demo field that exists, and DECISIONS.md gives the reason', (t) => {
  // DECISIONS.md is repository-only: the package does not ship it, so there the reasons cannot be read.
  if (!existsSync(path.join(ROOT, 'DECISIONS.md')))
    return t.skip('DECISIONS.md is not shipped in the package')
  const decisions = read('DECISIONS.md')
  assert.ok(map.keptText.length > 0)
  for (const id of map.keptText) {
    const m = /^([a-z_]+)\/([a-z0-9_-]+)\.([a-z_]+)$/.exec(id)
    assert.ok(m, `${id} is collection/slug.field`)
    const entry = defaults(m[1]).find((e) => e.slug === m[2])
    assert.ok(entry && m[3] in entry.data, `${id} names no field of the seed`)
    assert.ok(decisions.includes(id), `${id} has no reason in DECISIONS.md`)
  }
})

test('PAGE-8: the Blog page is covered by the trim rule of its posts, and no trim rule cuts a page (PAGE-2)', () => {
  const rule = map.trim.find((r) => r.slug === 'blog')
  assert.ok(rule)
  assert.equal(rule.collection, 'posts')
  assert.ok(rule.keep >= defaults('posts').length)
  assert.deepEqual(
    map.trim.filter((r) => r.collection === 'pages' || r.collection.endsWith('_page')),
    []
  )
  assert.deepEqual(map.hide, [])
})

test('DEF-1: no design-system role the slot does not define', (t) => {
  // the roles file is a repository-only record of the quickstart's slot contract (the package does not ship `inventory/`)
  if (!existsSync(path.join(ROOT, 'inventory/design-system-roles.json')))
    return t.skip('inventory/ is not shipped in the package')
  // the roles the template's slot contract (design-system-roles.json of the quickstart) declares, plus the knobs the kit reads
  const css = styles()
  const known = new Set(JSON.parse(read('inventory/design-system-roles.json')).declared)
  const used = new Set([...css.matchAll(/var\((--ds-[a-z0-9-]+)/g)].map((m) => m[1]))
  const extra = new Set([
    '--ds-weight-body',
    '--ds-weight-display',
    '--ds-weight-heading',
    '--ds-weight-button',
    '--ds-size-heading',
    '--ds-size-heading-phone',
    '--ds-size-display-phone',
    '--ds-c-accent-on-ink',
    '--ds-size-display',
    '--ds-leading-display',
    '--ds-tracking-display'
  ])
  assert.deepEqual(
    [...used].filter((r) => !known.has(r) && !extra.has(r)),
    []
  )
})

test('IDENT-2: the logo stays visible on a dark ground under a design system', () => {
  const css = read('src/styles/global.css')
  // the text lockup reads the heading role (dark on a light page, light on a dark one), never a fixed navy on a dark ground
  assert.match(css, /\.mg-logo \{[^}]*color: var\(--ds-c-heading,/)
  assert.match(css, /html\[data-theme="dark"\] \.mg-logo \{ color: var\(--color-heading\); \}/)
})

test('TDSR MODE-2: the theme toggle selector is the one the slot contract declares', () => {
  const cfg = JSON.parse(read('template.config.json'))
  assert.equal(cfg.qa.theme.selector, 'html')
  assert.equal(cfg.qa.theme.attribute, 'data-theme')
  assert.equal(cfg.qa.theme.values.dark, 'dark')
  assert.match(read('src/components/site/Header.astro'), /data-theme-toggle/)
})

test("LANG-2: every form of tools/forms.json has a `forms` rule (its words are translated and its mailbox is the customer's), and the taxonomy and the hero words are covered", () => {
  const forms = JSON.parse(read('tools/forms.json')).forms
  assert.ok(forms.length > 0)
  for (const form of forms) {
    const base = form.slug.replace(/-[a-z]{2}(?:-[a-z]{2})?$/i, '')
    assert.ok(
      (map.forms ?? []).some((r) => r.slug === base),
      `${form.slug} has no forms rule`
    )
  }
  assert.ok((map.terms ?? []).some((r) => r.taxonomy === 'category' && r.collections.includes('posts')))
  const slides = map.copy.find((c) => c.collection === 'slideshow' && c.field === 'items')
  for (const prop of ['title_dot', 'title', 'desc', 'btn_title'])
    assert.ok(slides.itemFields.includes(prop), `slideshow ${prop}`)
})
