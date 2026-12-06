// Which text slot is a link's label has one source in the kit: `blocks[].links[].labelId`. A link that shows words
// either names the slot those words come from (`labelId`, a slot of the same block), or says why its words are not a
// customer's to write (`fixedLabel: {rule, reason}`), decided here by rule, never by a list of link ids:
//   template-words  the words are the block's fixed text (`fixedText[]`): a CMS string such as "Forgot your
//                   password?", a copyright line, the "Previous article: ..." line of an article page;
//   icon-name       the link shows an icon only and its words are the icon's accessible name ("facebook");
//   pagination      a page number or "Go to next page" of the CMS pagination, linking the same listing at another
//                   result page;
//   control-value   a link with no address that shows only a number: the value of an in-page control (a rating
//                   star "1" to "5", a slide dot), which the control's script reads;
//   sort-control    a link opening the same listing in another order (`?orderby=`, `/by,name/dirdesc`): its words
//                   name a column the CMS sorts by;
//   filter-control  a link opening the same listing narrowed by a date (`?month=2026-07`, `?year=`): its words are the
//                   period and the count the template builds from the entries' dates, and the "all" link of the same rail;
//   menu-item       a link whose words are the label of an item of a menu the content map declares (a footer column
//                   "Team"): the label is renamed with the menu item, and another slot's equal words (a plan named
//                   "Team") are a coincidence;
//   taxonomy-term   a link to a category or tag archive (`/category/news`, `/tag/rye`): its words are the term's
//                   name, kept in the CMS taxonomy and printed by no content slot; a link of any address whose
//                   template stamp names the term that prints its words (`stamp.term`, link-stamps.mjs) is one too;
//   page-control    a link that acts inside the page and opens nothing (no address): the words belong to a control
//                   of the template (a tab, a badge, a list item), which no content slot prints.
// `linkLabelChecks` counts a link with words and neither, or with a `labelId` that is not a slot of its block.
import { normText } from '../../content-coverage/lib/normalize.mjs'

const hasWords = (s) => /[\p{L}\p{N}]/u.test(s)

/** Every slot id a block declares: its slots, demo facts, list rows, and slots of other blocks shown in it. */
export function blockSlotIds(kit) {
  const out = new Map(kit.blocks.map((b) => [b.id, new Set()]))
  for (const b of kit.blocks) {
    const add = (x) => {
      if (!x?.id) return
      out.get(b.id).add(x.id)
      for (const other of x.alsoShownIn ?? []) out.get(other)?.add(x.id)
    }
    for (const s of b.slots ?? []) add(s)
    for (const d of b.demoOwned ?? []) add(d)
    for (const l of b.lists ?? []) {
      for (const s of l.rowSlots ?? []) {
        add(s)
        for (const x of Array.isArray(s.slots) ? s.slots : []) add(x)
      }
      for (const r of l.rows ?? []) for (const s of r.slots ?? []) add(s)
    }
  }
  return out
}

const wordsOf = (s) => s.match(/[\p{L}\p{N}']+/gu) ?? []

/**
 * True when the label is made only of the block's fixed texts (each whole, or the label is a piece of one). Words
 * left over that repeat a word of a fixed text found in the label, whole or cut short, are its step word
 * ("Next article: X" and "Next", "Previous article: X" and "Prev").
 */
function fixedWords(label, fixed) {
  const n = normText(label)
  if (fixed.some((f) => f.includes(n))) return true
  let rest = n
  const found = []
  for (const f of [...fixed].sort((a, b) => b.length - a.length))
    if (rest.includes(f)) {
      found.push(f)
      rest = rest.split(f).join(' ')
    }
  if (!hasWords(rest)) return true
  const seen = found.flatMap(wordsOf)
  return (
    found.length > 0 &&
    wordsOf(rest).every((w) => seen.some((s) => s === w || (w.length >= 3 && s.startsWith(w))))
  )
}

const iconName = (l) =>
  !!l.icon && [l.icon.title, l.icon.network].some((x) => x && normText(x) === normText(l.label))

/**
 * The address without its result page parameter, and whether it had one: Joomla's `start` (a whole number, 0 up), an
 * EmDash theme's `page` or WordPress's `paged` (a whole number, 1 up). A `/page/N/` path is not read as one: nothing
 * tells it from a real page at that path.
 */
function resultPage(path) {
  try {
    const u = new URL(String(path), 'http://kit.invalid')
    const numbers = { start: /^\d+$/, page: /^[1-9]\d*$/, paged: /^[1-9]\d*$/ }
    let start = false
    for (const [k, whole] of Object.entries(numbers))
      if (whole.test(u.searchParams.get(k) ?? '')) {
        start = true
        u.searchParams.delete(k)
      }
    return { base: `${u.pathname}?${u.searchParams}`, start }
  } catch {
    return null
  }
}

/**
 * The link opens the listing its block is shown on at another result page (`?start=`, `?page=`, `?paged=`), or a
 * result page of a list the kit paged through under another address (a menu page showing an author's list, whose
 * router writes the author's own address in the pager).
 */
function paginationLink(l, pagePaths, pagedBases) {
  if (!l.target) return false
  const to = resultPage(l.target)
  if (!to) return false
  if (to.start && pagedBases.has(to.base)) return true
  return pagePaths.some((p) => {
    const at = resultPage(p)
    return at && at.base === to.base && (at.start || to.start) && String(p) !== String(l.target)
  })
}

/** A link to no page (none, `#` or `javascript:`) whose words are digits only: a control's value. */
const controlValue = (l) =>
  (!l.target || /^(?:#|javascript:)/i.test(String(l.target))) &&
  /^[\p{N}\s.,/]+$/u.test(String(l.label ?? '').trim())

const ORDER_WORDS =
  /(?:^|[?&/,_])(?:order(?:by|ing)?|sort(?:by)?|dir(?:asc|desc)?|filter_order(?:_dir)?|by)(?:[=,/]|$)/i

/** The link opens one of the block's pages again in another order: the page path, then order words only. */
function sortLink(l, pagePaths) {
  if (!l.target) return false
  const to = String(l.target)
  return pagePaths.some((p) => {
    const base = String(p).split('?')[0].replace(/\/$/, '')
    if (!base || !to.startsWith(base) || to === String(p)) return false
    const rest = to.slice(base.length)
    return /^[/?]/.test(rest) && ORDER_WORDS.test(rest)
  })
}

const FILTER_WORDS = /[?&](?:month|year|date)=/i

/** The link opens one of the block's pages again narrowed by a date filter: the page path, then a date parameter. */
function filterLink(l, pagePaths) {
  if (!l.target) return false
  const to = String(l.target)
  return pagePaths.some((p) => {
    const base = String(p).split('?')[0].replace(/\/$/, '')
    if (!base || !to.startsWith(base) || to === String(p)) return false
    return FILTER_WORDS.test(to.slice(base.length))
  })
}

/**
 * The archive path of each taxonomy term the content map gives a page: an `itemPages` entry or a listed page named by
 * the term's slot key (EmDash `taxonomy.<name>.<term>`), as path -> term slot key. A theme may serve a category at a
 * path of its own (`/category-blog`), which no `/category/<slug>` segment says.
 * @param {object|null} map the content map
 * @returns {Map<string, string>}
 */
export function termPathsOf(map) {
  const terms = new Set((map?.slots ?? []).filter((s) => s.type === 'term').map((s) => s.key))
  const out = new Map()
  const add = (path, key) => {
    const p = String(path ?? '')
      .split(/[?#]/)[0]
      .replace(/\/$/, '')
    if (p && terms.has(key) && !out.has(p)) out.set(p, key)
  }
  for (const [key, ip] of Object.entries(map?.itemPages ?? {})) add(ip?.path, key)
  for (const pg of map?.pages ?? []) add(pg.openAs ?? pg.route, pg.entity)
  return out
}

/**
 * The link opens a category or tag archive of the CMS: the path holds a `category` or `tag` segment, or is the page
 * the content map gives a taxonomy term (`termPaths`, `termPathsOf`).
 */
const taxonomyLink = (l, termPaths = new Map()) => {
  const path = String(l.target ?? '').split(/[?#]/)[0]
  return /(?:^|\/)(?:category|tag)\/[^/]+/i.test(path) || termPaths.has(path.replace(/\/$/, ''))
}

/** The link acts inside the page and opens nothing. */
const pageControl = (l) =>
  l.action === 'page-control' && (!l.target || /^(?:#|javascript:)/i.test(String(l.target)))

const REASONS = {
  'template-words':
    "the link's words are the block's fixed text (a CMS or template string), not a slot the customer writes",
  'icon-name': "the link shows an icon only; its words are the icon's accessible name, not a slot",
  pagination:
    'a CMS pagination control: a page number or step word linking the same listing at another result page',
  'control-value':
    'an in-page control with no address (a rating star, a slide dot): its number is the value the script reads',
  'sort-control':
    "a listing's sort control: it opens the same listing in another order and names the CMS column",
  'filter-control':
    "a listing's date filter: it opens the same listing narrowed to a period; its words are the period and count the template builds from the entries' dates",
  'menu-item':
    'a menu item of the content map: its label is renamed with the menu item, and no content slot prints it',
  'taxonomy-term':
    "a category or tag archive link: its words are the term's name in the CMS taxonomy, printed by no content slot",
  'page-control':
    "an in-page control of the template with no address (a tab, a badge, a list item): its words are the template's, no content slot prints them"
}

/**
 * Sets `fixedLabel: {rule, reason}` on every link that shows words, names no `labelId` and matches a rule above;
 * removes a stale one from a link that now names its slot. Returns how many links carry one.
 * @param {object} kit changed in place
 * @param {object|null} [map] the content map: a link to a page it gives a taxonomy term is a term link too
 */
export function fixedLinkLabels(kit, map = null) {
  const termPaths = termPathsOf(map)
  const menuLabels = new Set()
  const collect = (items) => {
    for (const i of items ?? []) {
      const n = normText(i?.label ?? '')
      if (n) menuLabels.add(n)
      collect(i?.children)
    }
  }
  for (const m of map?.menus ?? []) collect(m.items)
  const pathsOf = new Map(kit.blocks.map((b) => [b.id, []]))
  for (const p of kit.pages ?? []) {
    const ids = Array.isArray(p.blocks) ? p.blocks : Object.values(p.blocks ?? {}).flat()
    for (const id of new Set(ids)) pathsOf.get(id)?.push(p.path)
  }
  const pagedBases = new Set(
    (kit.pages ?? [])
      .map((p) => resultPage(p.path))
      .filter((r) => r?.start)
      .map((r) => r.base)
  )
  let fixed = 0
  for (const b of kit.blocks) {
    const texts = (b.fixedText ?? []).map((t) => normText(t.text ?? '')).filter(Boolean)
    for (const l of b.links ?? []) {
      delete l.fixedLabel
      if (l.labelId || !hasWords(normText(l.label ?? ''))) continue
      const rule = paginationLink(l, pathsOf.get(b.id) ?? [], pagedBases)
        ? 'pagination'
        : controlValue(l)
          ? 'control-value'
          : sortLink(l, pathsOf.get(b.id) ?? [])
            ? 'sort-control'
            : filterLink(l, pathsOf.get(b.id) ?? [])
              ? 'filter-control'
              : iconName(l)
                ? 'icon-name'
                : texts.length && fixedWords(l.label, texts)
                  ? 'template-words'
                  : l.target && menuLabels.has(normText(l.label ?? ''))
                    ? 'menu-item'
                    : taxonomyLink(l, termPaths) || l.stamp?.term
                      ? 'taxonomy-term'
                      : pageControl(l)
                        ? 'page-control'
                        : null
      if (!rule) continue
      l.fixedLabel = { rule, reason: REASONS[rule] }
      fixed++
    }
    // The rail's own "all" link: the unfiltered address of the listing the other links of the block narrow by date.
    const narrowed = new Set(
      (b.links ?? [])
        .filter((l) => l.fixedLabel?.rule === 'filter-control')
        .map((l) => String(l.target).split('?')[0].replace(/\/$/, ''))
    )
    for (const l of b.links ?? []) {
      if (l.labelId || l.fixedLabel || !l.target || !hasWords(normText(l.label ?? ''))) continue
      if (!narrowed.has(String(l.target).split('?')[0].replace(/\/$/, '')) || String(l.target).includes('?'))
        continue
      l.fixedLabel = { rule: 'filter-control', reason: REASONS['filter-control'] }
      fixed++
    }
  }
  return fixed
}

/**
 * Self-check: every link that shows words names a slot of its own block as its label (`labelId`), or carries the
 * reason its words are fixed (`fixedLabel`). Returns how many do neither; each one is listed in `errors`.
 * @param {{kit: object, errors: object[]}} o
 */
export function linkLabelChecks({ kit, errors }) {
  const slots = blockSlotIds(kit)
  let wrong = 0
  for (const b of kit.blocks)
    for (const l of b.links ?? []) {
      const field = `blocks[${b.id}].links[${l.id}]`
      if (l.labelId) {
        if (slots.get(b.id)?.has(l.labelId)) continue
        wrong++
        errors.push({
          kind: 'link-label',
          field: `${field}.labelId`,
          reason: `label slot ${l.labelId} is not a slot of the block`
        })
      } else if (hasWords(normText(l.label ?? '')) && !l.fixedLabel?.reason) {
        wrong++
        errors.push({
          kind: 'link-label',
          field,
          reason: `the link "${String(l.label).slice(0, 50)}" shows words but names no label slot and no reason they are fixed`
        })
      }
    }
  return wrong
}

/**
 * Settle every link label of a kit already written (no browser, no capture): drop the retired `labelOf` copy from
 * every slot, name each link's label slot again from the content map, list a slot named now on its block (as
 * assemble does, `listLabelSlots` of coverage-gate.mjs), mark the fixed ones, and count the rest.
 * @param {object} kit changed in place
 * @param {{map: object, linkLabelSlots: Function, listLabelSlots?: Function}} o
 */
export function relabelKit(kit, { map, linkLabelSlots, listLabelSlots }) {
  for (const b of kit.blocks) for (const s of b.slots ?? []) delete s.labelOf
  const set = linkLabelSlots(kit, map)
  listLabelSlots?.(kit, map)
  const fixed = fixedLinkLabels(kit, map)
  kit.errors = (kit.errors ?? []).filter((e) => e.kind !== 'link-label')
  kit.checks = { ...kit.checks, linksWithoutLabel: linkLabelChecks({ kit, errors: kit.errors }) }
  return { set, fixed, wrong: kit.checks.linksWithoutLabel }
}
