// Which door holds a kit link on this site (TracyHQ/tracy#371): nothing here writes. A link's address is held by its own link slot,
// by the link slot of its label's row or anchor, by a link slot of its block that holds the address the kit measured, by a menu
// item when a menu module prints it, or inside a slot of words. Several links can share one address (a card's picture and name).
import { isDeepStrictEqual } from 'node:util'
import { isAudioSlot } from 'website-opportunities/domain/audio-source.mjs'
import { contentMapKey } from '../lib/site-copy/contract-mapping.js'
import { ownTwin } from './kit-buttons.js'

const each = (value) => (Array.isArray(value) ? value : [])
const slashless = (path) =>
  String(path ?? '')
    .replace(/^\/+|\/+$/g, '')
    .toLowerCase()
const ANCHOR = /(?:\(\(|<)a href="#"/g
const anchorParent = (xpath) =>
  /^(.*)\/(?:text\(\)(?:\[\d+\])?|@href)$/.exec(String(xpath ?? ''))?.[1] ?? null
const NOT_ADDRESSES = new Set(['business.video', 'business.audio'])

/** Media identity is explicit: no URL, label, row position or shared-slot fallback. */
export function audioBindingMatches(slot, link, block) {
  const binding = link?.sourceBinding
  return (
    isAudioSlot(slot) &&
    link?.action === 'media-source' &&
    link.mediaKind === 'audio' &&
    contentMapKey(link.sourceSlot) === slot.key &&
    contentMapKey(link.id) === slot.key &&
    !link.labelId &&
    /^article-\d+$/.test(slot.entity) &&
    slot.column === 'attribs' &&
    slot.jsonPath?.length === 3 &&
    slot.jsonPath[0] === 'ctm_audio' &&
    slot.jsonPath[1] === 'audio-src' &&
    /^(?:0|[1-9]\d*)$/.test(String(slot.jsonPath[2])) &&
    Number.isSafeInteger(Number(slot.jsonPath[2])) &&
    slot.group?.id === `${slot.entity}.audio.${Number(slot.jsonPath[2])}` &&
    slot.group?.item === Number(slot.jsonPath[2]) &&
    slot.group?.kind === 'business' &&
    [block?.source?.entity, ...each(block?.source?.contains)].includes(slot.entity) &&
    binding?.entity === slot.entity &&
    binding.column === slot.column &&
    isDeepStrictEqual(binding.jsonPath, slot.jsonPath) &&
    isDeepStrictEqual(binding.group, slot.group) &&
    link.target === slot.sample
  )
}

/**
 * The one link a slot's words are, when the whole value is a single anchor around its words: the contract's own markup
 * (`((a class="btn" href="/about-us"))Book a table((/a))`, a WordPress button block) or HTML. Its parts, or null.
 * @param {unknown} value
 * @returns {{ open: string, href: string, rest: string } | null}
 */
export function soleAnchor(value) {
  const text = String(value ?? '').trim()
  const found =
    /^(\(\(a\b[^()]*?\bhref=")([^"]*)("[^()]*\)\))((?:(?!\(\(\/?a\b)[\s\S])*\(\(\/a\)\))$/.exec(text) ??
    /^(<a\b[^<>]*?\bhref=")([^"]*)("[^<>]*>)((?:(?!<\/?a\b)[\s\S])*<\/a>)$/.exec(text)
  return found ? { open: found[1], href: found[2], rest: found[3] + found[4] } : null
}

/** The value with its sole anchor sent to `url`, or null when the value is no sole anchor. */
export function withSoleAnchorAt(value, url) {
  const anchor = soleAnchor(value)
  return anchor ? `${anchor.open}${String(url).replace(/"/g, '%22')}${anchor.rest}` : null
}

/** A slot that holds an address, as opposed to words: the map's url type, or a `*_url` role kept in a text column. */
export const holdsAddress = (slot) =>
  !NOT_ADDRESSES.has(slot?.role) && (slot?.type === 'url' || String(slot?.role ?? '').endsWith('_url'))

const digitsOf = (value) => String(value ?? '').replace(/[^0-9]/g, '')

/**
 * Whether the template prints this link's address from its own words: a phone link whose number is its label's digits, an
 * e-mail link whose address is its label (a Joomla contact prints `tel:` and `mailto:` from the contact's own fields). The
 * address then follows the words, whoever writes them. Dev lat31b (23/11/2026): JA Boxing's contact page printed the club's
 * own number and address, yet both links were refused lines ("it keeps opening tel:#").
 */
export function addressFromLabel(link) {
  const target = String(link?.target ?? '')
  const label = String(link?.label ?? '').trim()
  if (!label || !link?.labelId) return false
  if (/^tel:/i.test(target)) return digitsOf(target).length >= 6 && digitsOf(target) === digitsOf(label)
  if (/^mailto:/i.test(target)) return target.slice(7).trim().toLowerCase() === label.toLowerCase()
  return false
}

/** A control the kit measured as acting inside the page: a panel, a modal, a form, a picture's lightbox. */
export const actsInsidePage = (link) =>
  link?.action === 'page-control' && Boolean(link.opens || link.icon?.mechanism === 'image-file')

/** The path a captured value opens: a menu item's or the home page's. */
function pathOfValue(value, rowsById) {
  const text = String(value ?? '')
  const item = /^index\.php\?Itemid=(\d+)$/.exec(text)
  if (item) {
    const row = rowsById.get(Number(item[1]))
    if (!row) return null
    return Number(row.home) === 1 ? '' : slashless(row.path)
  }
  if (text === 'index.php') return ''
  return text.startsWith('/') ? slashless(text) : null
}

const lastIndex = (slot) => {
  const last = each(slot?.jsonPath).at(-1)
  return typeof last === 'number' ? last : 0
}

/** The links of a block with no address the kit measured, in page order, against the anchors of its slots of words. */
function anchorsOfBlock(block, slots) {
  const holders = slots
    .filter((s) => s.entity === block?.source?.entity && !holdsAddress(s))
    .map((s) => ({
      key: s.key,
      order: lastIndex(s),
      count: String(s.sample ?? '').match(ANCHOR)?.length ?? 0
    }))
    .filter((s) => s.count)
    .sort((a, b) => a.order - b.order)
  const anchors = holders.flatMap((h) => Array.from({ length: h.count }, () => h.key))
  const links = each(block?.links)
    .filter((l) => !l?.target && !l?.labelId)
    .sort((a, b) => Number(a?.position ?? 0) - Number(b?.position ?? 0))
  const found = new Map()
  if (anchors.length === links.length) links.forEach((l, i) => found.set(l.id, anchors[i]))
  return found
}

/**
 * @param {{ kit: object, reading: object, rows: object[], contentMap?: object }} input
 * @returns {(id: string) => { via: string, link?: object, block?: object, keys?: string[], key?: string, item?: number, row?: object }}
 *   `via`: "slot" (`keys` holds the address), "shared" (`keys` hold one address several links show), "menu", "words" (`key`
 *   holds it among its words), "anchor" (`key`, its label, is one anchor around its words), "words-only" (the plan names a
 *   slot of words), "none" (no door) or "no-kit-link"
 */
export function linkDoors({ kit, reading, rows, contentMap }) {
  const slotList = each(reading?.slots)
  // A slot an earlier run removed is not read any more, but the links of its words still are the links the kit lists.
  const removed = each(contentMap?.slots).filter((s) => s?.key in (reading?.removedSlots ?? {}))
  const slots = new Map(slotList.map((s) => [s?.key, s]))
  const rowsById = new Map(rows.map((r) => [Number(r.id), r]))
  const byId = new Map()
  const duplicates = new Set()
  const byLabel = new Map()
  for (const block of each(kit?.blocks))
    for (const link of each(block?.links)) {
      if (byId.has(link?.id)) duplicates.add(link.id)
      byId.set(link?.id, { link, block })
      if (link?.labelId && !byLabel.has(link.labelId)) byLabel.set(link.labelId, { link, block })
    }
  // The address slot each kit link is itself (its id is a slot of the map), by content map key.
  const ownSlotOfOther = new Map(
    [...byId.keys()]
      .filter((id) => typeof id === 'string' && holdsAddress(slots.get(contentMapKey(id))))
      .map((id) => [contentMapKey(id), id])
  )
  const anchorCache = new Map()
  const anchorsOf = (block) => {
    if (!anchorCache.has(block)) anchorCache.set(block, anchorsOfBlock(block, [...slotList, ...removed]))
    return anchorCache.get(block)
  }

  /** A label slot of another block standing for this block's own button: the slot its own field is, or null. */
  const twinOf = (link, block) => (link?.labelId ? ownTwin(link.labelId, block, contentMap) : null)

  /** The link slot of the label's row, or of the same anchor of an HTML field. */
  function byItsLabel(link, block) {
    const twin = twinOf(link, block)
    const label = slots.get(twin?.key ?? contentMapKey(link?.labelId))
    if (!label) return null
    const group = label.group?.id
    const inRow = group ? slotList.filter((s) => s.group?.id === group && holdsAddress(s)) : []
    if (inRow.length === 1) return inRow[0].key
    const parallel = parallelAddress(label)
    if (parallel) return parallel
    const anchor = anchorParent(label.xpath)
    if (!anchor) return null
    const sameAnchor = slotList.filter(
      (s) =>
        s.entity === label.entity &&
        s.column === label.column &&
        holdsAddress(s) &&
        anchorParent(s.xpath) === anchor
    )
    return sameAnchor.length === 1 ? sameAnchor[0].key : null
  }

  /**
   * The address in the same entry of parallel lists as its label: `slideshow[button2][i]` goes with `slideshow[btn-link2][i]`,
   * the list of the same number when the entry holds several addresses. Before (dev lat28, 22/11/2026), JA Diner's two
   * slides give their second buttons one demo address, so each button's link matched both slides' address slots, and the
   * plan's two targets were refused as one shared address.
   */
  function parallelAddress(label) {
    const path = Array.isArray(label?.jsonPath) ? label.jsonPath : null
    if (!path || path.length < 2 || !/^\d+$/.test(String(path.at(-1)))) return null
    const prefix = JSON.stringify(path.slice(0, -2).map(String))
    const entry = slotList.filter(
      (s) =>
        s.entity === label.entity &&
        s.column === label.column &&
        holdsAddress(s) &&
        Array.isArray(s.jsonPath) &&
        s.jsonPath.length === path.length &&
        String(s.jsonPath.at(-1)) === String(path.at(-1)) &&
        JSON.stringify(s.jsonPath.slice(0, -2).map(String)) === prefix
    )
    if (entry.length === 1) return entry[0].key
    const numberOf = (field) => /(\d+)\]?$/.exec(String(field))?.[1] ?? null
    const number = numberOf(path.at(-2))
    if (!number) return null
    const named = entry.filter((s) => numberOf(s.jsonPath.at(-2)) === number)
    return named.length === 1 ? named[0].key : null
  }

  /**
   * The link slots of its block that hold the address the kit measured on the link. A slot that is another kit link's own
   * address slot is that link's: it is left out when another candidate remains (a demo gives one placeholder address to
   * every link of a contact, so "Website" matched the four social links' slots too; JA Diner 1.0.8's two slides each print
   * the about page, and the second slide's button has a kit link of its own).
   */
  function byItsAddress(link, block) {
    const all = addressMatches(link, block)
    const others = all.filter((key) => !(ownSlotOfOther.has(key) && ownSlotOfOther.get(key) !== link?.id))
    return others.length ? others : all
  }

  function addressMatches(link, block) {
    if (!link?.target) return []
    const entities = new Set([
      block?.source?.entity,
      ...(twinOf(link, block) ? [] : [slots.get(contentMapKey(link.labelId))?.entity])
    ])
    const wanted = slashless(link.target)
    return slotList
      .filter(
        (s) =>
          entities.has(s.entity) && holdsAddress(s) && pathOfValue(s.sample ?? s.current, rowsById) === wanted
      )
      .map((s) => s.key)
  }

  return function doorOf(id) {
    const key = contentMapKey(id)
    const own = slots.get(key)
    const media = byId.get(id)
    if (media?.link?.action === 'media-source' || isAudioSlot(own)) {
      const bound =
        !duplicates.has(id) &&
        slotList.filter((s) => s.key === key).length === 1 &&
        audioBindingMatches(own, media?.link, media?.block)
      return {
        ...media,
        via: bound ? 'audio' : 'audio-refused',
        keys: bound ? [key] : [],
        reason: bound ? null : 'audio source needs one exact slot/article/track binding; no fallback allowed'
      }
    }
    // A phone or e-mail link the template prints from its own words follows them (`from-words`): an address slot beside it in
    // its row is another link's (the row's title or button), and its own id names a slot only when that slot holds its address.
    // Before (dev lat32, 23/11/2026) JA Boxing's two contact cards sent their call and e-mail links to the card's one address
    // slot, and the plugin refused three of them ("already sent to tel:# by another link").
    const kitLink = byId.get(id)?.link
    if (
      kitLink &&
      addressFromLabel(kitLink) &&
      !(own && holdsAddress(own) && String(own.sample ?? own.current ?? '') === kitLink.target)
    )
      return { via: 'from-words', ...byId.get(id) }
    if (own && holdsAddress(own)) return { via: 'slot', keys: [key], ...byId.get(id) }
    const found = byId.get(id) ?? byLabel.get(id)
    if (!found) return own ? { via: 'words-only', key } : { via: 'no-kit-link' }
    const { link, block } = found
    const labelled = byItsLabel(link, block)
    if (labelled) return { via: 'slot', keys: [labelled], ...found }
    const shared = byItsAddress(link, block)
    if (shared.length) return { via: 'shared', keys: shared, ...found }
    // The kit also names a menu on a link that merely opens that item's address: only a menu printed here is its door.
    if (link.menu && link.menuItem && (!block?.source?.entity || block.source.entity === link.menu)) {
      const item = Number(String(link.menuItem).replace(/^menuItem-/, ''))
      return { via: 'menu', item, row: rowsById.get(item), ...found }
    }
    const inWords = anchorsOf(block).get(link.id)
    if (inWords) return { via: 'words', key: inWords, ...found }
    // The link is its label's words: the label slot holds one anchor around them, at the address the kit read (a WordPress
    // button block). The address is rewritten inside those words (`via: 'anchor'`). Before (dev arabian-tea-wp8, 27/11/2026)
    // no door held a WordPress button, and every one kept the demo's page.
    const label = slots.get(twinOf(link, block)?.key ?? contentMapKey(link.labelId))
    const anchor = label ? (soleAnchor(label.current) ?? soleAnchor(label.sample)) : null
    if (anchor && link.target && slashless(anchor.href) === slashless(link.target))
      return { via: 'anchor', key: label.key, ...found }
    return { via: 'none', ...found }
  }
}

export { slashless }
