// A link whose words two slots print has one slot that printed it: the template stamped the field on the link's own
// element or on the element holding its words (`data-tracy-src="emdash:<collection>:<id>:<slug> field:<field>"`, read by
// site/read-emdash-sections.js on a page opened with `X-Tracy-Preview: pick`). `stampLinks` copies what the stamps name
// onto each kit link as `stamp: {slots, term}`, from the page paths the link's block is on:
//   slots  the keys of the map's text slots the stamps name (a repeater field names every cell of it);
//   term   the key of the taxonomy term slot a stamp names whose words are the link's: the link shows a term's name,
//          which no block slot prints (`fixedLinkLabels` explains it as `taxonomy-term` whatever its address).
// A link no stamp reaches gets none, so a kit read without stamps is left as it was.
import { normText } from '../../content-coverage/lib/normalize.mjs'
import { neutralKey } from './ids.mjs'
import { rootField } from './site/adapters/emdash-map.mjs'

const pathOf = (u) =>
  String(u ?? '')
    .replace(/^[a-z][a-z0-9+.-]*:\/\/[^/]+/i, '')
    .replace(/[?#].*$/, '')
    .replace(/\/+$/, '') || '/'

/** The keys a stamp may name a term slot by: `taxonomy.<name>.<term>` written as collection, slug and field. */
const termKeys = (st) => [
  `${st.collection}.${st.slug}`,
  `${st.collection}.${st.slug}.${st.field}`,
  `${st.collection}.${st.field}.${st.slug}`
]

/** The blocks of a page in page order: the widest width's list when the page keeps one per width. */
const blocksOf = (p) => {
  if (Array.isArray(p.blocks)) return p.blocks
  const widths = Object.keys(p.blocks ?? {}).sort((a, b) => Number(b) - Number(a))
  return widths.length ? p.blocks[widths[0]] : []
}

/**
 * Sets `stamp` on every link of the kit that the page's own link list gives stamps. The links of a page's blocks, in
 * block order, are found among the page's shown links (`map.linkStamps[path]`, every one with its own stamps) by
 * their words and address, each next one after the one before: a link takes the stamps of its own element, never
 * those of another link with the same words and address. A block on several pages must get the same stamps from
 * all of them, else it gets none. Removes a stale `stamp` first. Returns how many links carry one.
 * @param {object} kit changed in place
 * @param {object} map the content map with `linkStamps` (emdash-map.mjs), else nothing is done
 */
export function stampLinks(kit, map) {
  for (const b of kit.blocks) for (const l of b.links ?? []) delete l.stamp
  const stamped = map.linkStamps
  if (!stamped) return 0
  const cellsOf = new Map()
  const terms = new Map()
  for (const s of map.slots ?? []) {
    if (s.type === 'term') terms.set(neutralKey(s.key), s)
    if (s.type !== 'text') continue
    const k = `${s.mapEntity ?? s.entity}|${rootField(s.target?.field)}`
    cellsOf.set(k, [...(cellsOf.get(k) ?? []), neutralKey(s.key)])
  }
  const byPath = new Map()
  for (const [path, links] of Object.entries(stamped)) byPath.set(pathOf(path), links)
  const blockOf = new Map(kit.blocks.map((b) => [b.id, b]))
  // block id -> link id -> the stamp each page read for it, as JSON ('' when the page's link has none).
  const seen = new Map()
  for (const p of kit.pages ?? []) {
    const onPage = byPath.get(pathOf(p.path))
    if (!onPage) continue
    let at = 0
    for (const id of new Set(blocksOf(p))) {
      for (const l of blockOf.get(id)?.links ?? []) {
        if (!l.target) continue
        const words = normText(l.label ?? '')
        const to = pathOf(l.target)
        let j = at
        while (
          j < onPage.length &&
          !(normText(onPage[j].label ?? '') === words && pathOf(onPage[j].href) === to)
        )
          j++
        if (j === onPage.length) continue
        at = j + 1
        const mine = new Map(seen.get(id) ?? [])
        mine.set(l.id, [...(mine.get(l.id) ?? []), stampOf(onPage[j].stamps ?? [], words, cellsOf, terms)])
        seen.set(id, mine)
      }
    }
  }
  let set = 0
  for (const [id, links] of seen)
    for (const l of blockOf.get(id).links) {
      const reads = (links.get(l.id) ?? []).map((x) => JSON.stringify(x))
      if (!reads.length || new Set(reads).size > 1) continue
      const stamp = JSON.parse(reads[0])
      if (!stamp) continue
      l.stamp = stamp
      set++
    }
  return set
}

/** What one link's stamps name: `{slots, term}`, or null when they name no text slot and no term of its words. */
function stampOf(stamps, words, cellsOf, terms) {
  const slots = new Set()
  let term = null
  for (const st of stamps) {
    for (const key of cellsOf.get(`${st.collection}.${st.slug}|${rootField(st.field)}`) ?? []) slots.add(key)
    for (const k of termKeys(st)) {
      const t = terms.get(neutralKey(k))
      if (t && normText(t.sample ?? '') === words) term = neutralKey(t.key)
    }
  }
  if (!slots.size && !term) return null
  return { ...(slots.size ? { slots: [...slots].sort() } : {}), ...(term ? { term } : {}) }
}
