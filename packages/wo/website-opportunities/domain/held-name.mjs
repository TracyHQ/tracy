// A business name a site brief holds off the site (#1791: `name-differs-from-own-marks`, or the owner's off) is named by
// nothing the site is built from: not the brief's brand, not the research brand an agent reads. Pure, its one import
// pure too (`name-mark.mjs`): the brief and the app's build paths both read it.

import { sharedMarkOf } from './name-mark.mjs'

/** Whether a brief holds its business name off the site: its `name` fact is decided off. */
export const nameHeldOf = (brief) =>
  (Array.isArray(brief?.facts) ? brief.facts : []).some((f) => f?.field === 'name' && f.onSite === false)

/** The reasons the brief's `name` fact is held off the site, as the fact records them. */
export const nameHeldReasonsOf = (brief) =>
  (Array.isArray(brief?.facts) ? brief.facts : []).find((f) => f?.field === 'name' && f.onSite === false)
    ?.reasons ?? []

const NAME_KEYS = ['name', 'displayName', 'handle', 'username']
const unnamed = (o) =>
  o && typeof o === 'object' && !Array.isArray(o)
    ? Object.fromEntries(Object.entries(o).filter(([k]) => !NAME_KEYS.includes(k)))
    : o

/**
 * A brand observation with no name in it (pure): its own name and the names of the website and social pages it was
 * read from are dropped, so no reader falls back to a held name or a handle. Other fields stay as they are.
 */
export function brandWithoutName(brand) {
  if (!brand || typeof brand !== 'object') return brand
  const out = unnamed(brand)
  for (const key of ['website', 'social']) if (brand[key]) out[key] = unnamed(brand[key])
  return out
}

/**
 * The mark every name of a held business shares (pure, `name-mark.mjs sharedMarkOf`): its held name's mark when each
 * other name its own marks give (the name's Missing entry, `otherNames`) begins with it, as "Ca - Men Local Bistro"
 * begins with "Ca-men" of "Ca-men - Com ca bien" (product owner, 01/12/2026). Null when the name is on the site, held
 * by the owner's own choice (`decidedBy: 'owner'`: the owner said no name) or for another reason than its own marks.
 * 🔒 Only a brief made with the mark goes by it: its stored business name is the mark (`brief.mjs` writes it there,
 * in its sitemap and in its brand alike). A brief saved before keeps its neutral identity, the one its stored SEO
 * title and brand still give, so no build mixes the two; it takes the mark when a new brief is made.
 */
export function heldSharedMarkOf(brief) {
  const fact = (Array.isArray(brief?.facts) ? brief.facts : []).find(
    (f) => f?.field === 'name' && f.onSite === false
  )
  if (!fact || fact.decidedBy === 'owner' || !(fact.reasons ?? []).includes('name-differs-from-own-marks'))
    return null
  const entry = (Array.isArray(brief?.missing) ? brief.missing : []).find((m) => m?.field === 'name')
  const mark = sharedMarkOf(fact.value, entry?.otherNames)
  return mark !== null && brief?.business?.name === mark ? mark : null
}

/**
 * The name the site goes by (pure): the business name when it is on the site. 🔒 While it is held, the mark every
 * name shares (`heldSharedMarkOf`, "Ca-men"), else the neutral identity the brief already gives a business it may not
 * name, its home page title made without the name (`seoOf`, for example "Coaching team in Dubai"); never the full held
 * name, which waits for the owner to confirm which of the names it is. Null when a held name has neither (a brief made
 * before it had one).
 */
export function siteNameOf(brief) {
  if (!nameHeldOf(brief)) return brief?.business?.name ?? null
  const mark = heldSharedMarkOf(brief)
  if (mark) return mark
  const home = (Array.isArray(brief?.sitemap) ? brief.sitemap : []).find((p) => p?.slug === 'home')
  const title = home?.seo?.title
  return typeof title === 'string' && title.trim() ? title.trim() : null
}

/**
 * The business as the site builders read it (pure): itself when its name is on the site; while the name is held, its
 * `name` and `displayName` are the name the site goes by (`siteNameOf`: the shared mark, else the neutral identity), so
 * no site title, pin, copy or meta prints the full held name. Every other field stays as it is.
 */
export function siteBusinessOf(brief) {
  const business = brief?.business ?? {}
  if (!nameHeldOf(brief)) return business
  const name = siteNameOf(brief)
  return {
    ...business,
    name,
    ...('displayName' in business ? { displayName: name } : {})
  }
}

/** The brief as the site builders read it: its business is the site's view of it (`siteBusinessOf`). */
export const siteBriefOf = (brief) =>
  brief && typeof brief === 'object' && nameHeldOf(brief)
    ? { ...brief, business: siteBusinessOf(brief) }
    : brief
