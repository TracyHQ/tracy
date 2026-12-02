/**
 * The link gate of this theme (TCH #1013): which page record each path is served by (the records
 * `src/pages/[...path].astro` routes to), wired to EmDash. A view calls `await liveLinks(Astro.request, locale, [urls…])`
 * and draws a link only while `live(url)`; the router answers 404 for a path whose record is off (`childLive`). The pure
 * half is `page-records.ts`. A child of an unticked page goes with it, whatever page lists it (`listed-children.ts`).
 */
import { getEmDashEntry } from 'emdash'
import { LOCALES } from './i18n'
import { linkChecker, type PageRecord, type RecordTable } from './page-records'
import { gateBlocks, isScriptUrl, linkHrefs, sameSitePath } from './data-links.ts'
import { publicOrigin } from './public-origin.ts'
import { withParents } from './parent-gate.ts'
import { postPath, type PostRow } from './posts'

const page = (slug: string): PageRecord => ({ collection: 'pages', slug })

/**
 * Path without its leading slash → the page record that serves it and every path below it (the longest key wins):
 * the ported pages at their menu paths. The news list's record is `category-blog`; its articles live under it
 * (`/category-blog/<slug>`), so with News unticked the list and every article answer 404 and nothing links to them; the
 * projects live under `portfolio` the same way. Each service page is its own record at its menu path under Services
 * (`services/<slug>`), so unticking one service takes that page alone, and unticking Services takes the overview and,
 * through `parent-gate.ts`, every service under it. The Portfolio menu's items of the same names
 * (`/portfolio/<category>`) are project categories of the `portfolio` record, not the service pages: they stay with
 * Portfolio, so unticking a service never takes its projects down.
 */
const RECORDS: RecordTable = {
  'category-blog': page('category-blog'),
  'about-us': page('about-us'),
  contact: page('contact'),
  services: page('services'),
  'services/managed-services': page('managed-services'),
  'services/software-development': page('software-development'),
  'services/cloud-services': page('cloud-services'),
  'services/app-development': page('app-development'),
  'services/it-consultancy': page('it-consultancy'),
  'services/database-security': page('database-security'),
  portfolio: page('portfolio'),
  'author-listing': page('author-listing'),
  'featured-articles': page('featured-articles'),
  'tagged-items': page('tagged-items'),
  tag: page('tagged-items')
}

/** One checker per request and locale, so each record is read once however many components ask. */
const perRequest = new WeakMap<Request, Map<string, ReturnType<typeof withParents>>>()

/**
 * Read the page records `urls` land on, and those of their parents (`parent-gate.ts`); returns `live(url)`, false for a URL
 * whose page is off or that hangs under a page that is off (a link to this site's own origin counts as its path; an external
 * link, `tel:`, `mailto:` and `#` always pass): a child of an unticked page is unreachable and never linked.
 */
/** The origins this site answers on: the request's and the configured public one. */
function ownOrigins(request: Request): string[] {
  const own = new URL(request.url).origin
  try {
    return [own, publicOrigin(new URL(request.url))]
  } catch {
    return [own]
  }
}

export async function liveLinks(request: Request, locale: string, urls: readonly unknown[]) {
  const origins = ownOrigins(request)
  const asPath = (url: unknown) => sameSitePath(url, origins) ?? url
  let byLocale = perRequest.get(request)
  if (!byLocale) perRequest.set(request, (byLocale = new Map()))
  let check = byLocale.get(locale)
  if (!check) {
    check = withParents(
      linkChecker(
        async ({ collection, slug }) => Boolean((await getEmDashEntry(collection, slug, { locale })).entry),
        RECORDS,
        LOCALES
      ),
      RECORDS,
      LOCALES
    )
    byLocale.set(locale, check)
  }
  const live = await check(urls.map(asPath))
  // a script URL is never live, whatever the pages say: the link goes, its words stay
  return (url: unknown) => !isScriptUrl(url) && live(asPath(url))
}

/** Whether a path is reachable: the page record it lands on is published (a path no record owns always is). */
export async function childLive(request: Request, locale: string, path: string): Promise<boolean> {
  return (await liveLinks(request, locale, [path]))(path)
}

/** A Portable Text value without the links to pages that are off (`data-links.ts`): the words stay, plain. */
export async function liveBlocks<T>(request: Request, locale: string, blocks: T): Promise<T> {
  const live = await liveLinks(request, locale, linkHrefs(blocks))
  return gateBlocks(blocks, live)
}

/** The posts whose own page is reachable: with Blog (or Gallery) unticked a list draws no card that leads to a 404. */
export async function livePosts<T extends Pick<PostRow, 'slug' | 'category'>>(
  request: Request,
  locale: string,
  posts: readonly T[]
): Promise<T[]> {
  const live = await liveLinks(request, locale, posts.map(postPath))
  return posts.filter((p) => live(postPath(p)))
}
