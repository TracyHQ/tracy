/**
 * Which children of an unticked page a page the customer KEPT still lists (TCH #1013): none in this theme.
 *
 * 🔒 AN UNTICKED PAGE LEAVES NO REACHABLE CHILD. The pages that list another page's children are the front page (the
 * latest projects and news), the Portfolio and News lists, Featured Articles, Tagged Items and the header's mega menu;
 * they only link them, and `link-gate.ts` draws no link to a child whose page is off, so a news article goes with News,
 * a project with Portfolio and a service page with Services, whichever page would have listed it.
 * Pure, so node tests run it on the seed.
 */

/**
 * Every listed page of the Pages question (`tracy_site_pages.json`) → the paths of its children, as `link-gate.ts`
 * RECORDS serves them. A child lives under its page's key and goes with it; none is kept open by another page.
 */
export const LISTED_CHILDREN: Readonly<Record<string, readonly string[]>> = {
  'about-us': [],
  // the six service pages hang under the overview (`parent-gate.ts`); each is also a listed page of its own
  services: [
    '/services/managed-services',
    '/services/software-development',
    '/services/cloud-services',
    '/services/app-development',
    '/services/it-consultancy',
    '/services/database-security'
  ],
  'managed-services': [],
  'software-development': [],
  'cloud-services': [],
  'app-development': [],
  'it-consultancy': [],
  'database-security': [],
  // the project categories and every project: `/portfolio/<category>` and `/portfolio/<category>/<slug>`
  portfolio: ['/portfolio/*'],
  // every news article: `/category-blog/<slug>`
  'category-blog': ['/category-blog/*']
}

/** The child paths a kept page keeps open once their list page is unticked: always none (see above). */
export function listedChildren(): Set<string> {
  return new Set()
}
