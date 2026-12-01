#!/usr/bin/env node
// Applies the porting decisions of DECISIONS.md to site-model.json before compile-seed: names every ACM section, restores the
// picture paths the model cut to basenames, turns the Joomla articles into pages and posts with the fields the design prints, adds what
// the model drops (site chrome, contact, authors, tags, project fields, masthead texts) and writes src/lib/page-layout.json (which
// sections a page prints).
//   node ingest/shape-model.mjs <seed/site-model.json> <j6/inventory.json> <spec/sections.json> <spec/page-map.json> <spec/content.json>
import { execFileSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { decodeWith, stripTags } from './text.mjs'

const decode = decodeWith({
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#039;': "'",
  '&#39;': "'",
  '&nbsp;': ' '
})
const [file, inventoryFile, sectionsFile, pageMapFile, contentFile, webroot, snapshot] = process.argv.slice(2)
if (!file || !inventoryFile || !sectionsFile || !pageMapFile || !contentFile || !webroot) {
  console.error(
    'usage: shape-model.mjs <site-model.json> <inventory.json> <sections.json> <page-map.json> <content.json> <webroot>'
  )
  process.exit(2)
}
const model = JSON.parse(readFileSync(file, 'utf8'))
const inventory = JSON.parse(readFileSync(inventoryFile, 'utf8'))
const sections = JSON.parse(readFileSync(sectionsFile, 'utf8'))
const pageMap = JSON.parse(readFileSync(pageMapFile, 'utf8'))
const content = JSON.parse(readFileSync(contentFile, 'utf8'))
const before = model.records.length
const text = { type: 'text' }

// ---- sections: records of one type are in module-id order in both files, so they pair by position.
// Unpublished modules of the release (112, 152, 155) and the FAQ block 121 (published, but the Home does not print it) are left out.
const NAME = {
  110: 'header-contact',
  111: 'home-hero',
  113: 'home-services',
  114: 'home-testimonials',
  115: 'home-feature-1',
  117: 'home-team',
  123: 'home-cta',
  125: 'social',
  132: 'about-why',
  133: 'about-cta',
  134: 'about-features',
  135: 'about-team',
  136: 'about-partners',
  139: 'testimonials-bottom',
  150: 'mega-services',
  153: 'home-feature-2',
  154: 'home-feature-3',
  159: 'home-partners',
  161: 'home-stats',
  163: 'service-cta'
}
const DROP = new Set(['112', '121', '147', '152', '155'])
const byType = {}
for (const m of sections.acm) (byType[m.type.replace(/-/g, '_')] ??= []).push(m)
const sectionInfo = {}
for (const [type, mods] of Object.entries(byType)) {
  const recs = model.records.filter((r) => r.type === type)
  if (recs.length !== mods.length) throw new Error(`${type}: ${recs.length} entries, ${mods.length} modules`)
  const drop = []
  recs.forEach((rec, i) => {
    const id = String(mods[i].id)
    if (DROP.has(id)) return drop.push(rec)
    if (!NAME[id]) throw new Error(`module ${id} (${type}) has no name`)
    rec.slug = NAME[id]
    sectionInfo[NAME[id]] = {
      type,
      style: mods[i].style,
      module: id,
      spacing: mods[i].spacing,
      position: mods[i].position
    }
  })
  model.records = model.records.filter((r) => !drop.includes(r))
}
for (const t of ['accordion', 'slideshow', 'text_slider', 'statistics'])
  if (!model.records.some((r) => r.type === t)) model.types = model.types.filter((x) => x.name !== t)

// the model keeps a picture as a bare basename (`item-1.jpg`), which several folders share; the module's own parameters carry the
// whole path, so every picture field gets it back.
const fullPath = (v) => String(v).split('#')[0]
const isImg = (v) => typeof v === 'string' && /^images\/.+\.(jpe?g|png|gif|svg|webp)(#|$)/i.test(v)
for (const [slug, info] of Object.entries(sectionInfo)) {
  const rec = model.records.find((r) => r.type === info.type && r.slug === slug)
  const mod = sections.acm.find((m) => String(m.id) === info.module)
  const norm = (k) => k.replace(/-/g, '_')
  for (const [k, v] of Object.entries(mod.fields ?? {}))
    if (isImg(v) && norm(k) in rec.values) rec.values[norm(k)] = fullPath(v)
  ;(mod.items ?? []).forEach((it, i) => {
    for (const [k, v] of Object.entries(it))
      if (isImg(v) && rec.values.items?.[i] && norm(k) in rec.values.items[i])
        rec.values.items[i][norm(k)] = fullPath(v)
  })
}

// the stat strip (module 161) draws its icons as inline SVG in the module parameters (the adapter cuts them at the first `<`): the SVGs
// are written as files under the webroot's `images/tracy-vega/` so the importer carries them as pictures like every other icon.
{
  const p = JSON.parse(
    JSON.parse(inventory.modules.find((m) => String(m.id) === '161').params)['jatools-config']
  )
  const logos = p['features-intro']['slideshow[data]']['slideshow[data][logo]']
  const rec = model.records.find((r) => r.type === 'features_intro' && r.slug === 'home-stats')
  mkdirSync(`${webroot}/images/tracy-vega`, { recursive: true })
  logos.forEach((svg, i) => {
    const out = `images/tracy-vega/strip-${i + 1}.svg`
    writeFileSync(`${webroot}/${out}`, svg.replaceAll('((', '<').replaceAll('))', '>').trim() + '\n')
    rec.values.items[i].logo = out
  })
}

// the section's own heading block (eyebrow pill + big title) and bottom button: module parameters the model drops
{
  const menuPath = (link) => {
    const id = /Itemid=(\d+)/.exec(link ?? '')?.[1]
    const row = inventory.menu.find((m) => m.id === id)
    return row ? `/${row.path}` : ''
  }
  for (const [slug, info] of Object.entries(sectionInfo)) {
    if ((info.type === 'hero' && info.style !== 'style-2') || info.type === 'contact_info') continue
    const p = JSON.parse(inventory.modules.find((m) => String(m.id) === info.module).params)
    const vals = {
      main_title: String(p['main-section'] ?? ''),

      bottom_desc: String(p['bottom-desc'] ?? ''),
      bottom_btn_title: String(p['title-btn'] ?? ''),
      bottom_btn_link: p['title-btn'] ? menuPath(p['link-btn']) : '',
      bottom_btn_type: p['title-btn'] ? String(p['type-btn'] ?? 'primary') : ''
    }
    const type = model.types.find((t) => t.name === info.type)
    for (const name of Object.keys(vals))
      if (!type.fields.some((f) => f.name === name)) type.fields.push({ name, ...text })
    Object.assign(model.records.find((r) => r.type === info.type && r.slug === slug).values, vals)
  }
}

// the four cards of the Services mega panel (module 150) are header chrome like the rest of that panel (its three titles and
// `industry_items`): the panel is drawn on every page inside <header>, so the cards are the chrome repeater `mega_cards`, not a section
// entry and no section of the page layout. Only the fields the panel prints are carried (DECISIONS L28).
const megaRec = model.records.find((r) => r.type === 'features_intro' && r.slug === 'mega-services')
if (!megaRec) throw new Error('module 150 (mega-services) is missing')
const megaCards = (megaRec.values.items ?? []).map((i) => ({
  img_icon: i.img_icon,
  title: i.title,
  link: i.link
}))
model.records = model.records.filter((r) => r !== megaRec)
delete sectionInfo['mega-services']

// ---- page layout: which sections a page prints, in the order of its positions. 127 (copyright), 125/126 (footer) and 156 are chrome.
const DYN = {
  122: 'news-band',
  162: 'success-stories',
  138: 'services-cards',
  148: 'other-services',
  146: 'related-posts',
  140: 'service-contact'
}
const ORDER_HOME = ['111', '161', '113', '114', '115', '153', '154', '117', '162', '159', '123', '122']
const pages = {}
const PAGE_RENAME = { '/category-blog': '/category-blog' }
for (const pg of pageMap.pages) {
  const list = []
  const ids = pg.sections.flatMap((s) => s.modules.map(String))
  const ordered = pg.path === '/' ? ORDER_HOME : ids
  for (const id of ordered) {
    if (['126', '127', '156', '128', '121'].includes(id)) continue
    if (NAME[id]) list.push({ section: NAME[id] })
    else if (DYN[id]) list.push({ dynamic: DYN[id] })
  }
  pages[PAGE_RENAME[pg.path] ?? pg.path] = list
}
writeFileSync(
  new URL('../src/lib/page-layout.json', import.meta.url),
  JSON.stringify({ sections: sectionInfo, pages }, null, 2) + '\n'
)

// ---- pages kept (DECISIONS D8): the ported set
const SERVICE_SLUGS = [
  'managed-services',
  'software-development',
  'cloud-services',
  'app-development',
  'it-consultancy',
  'database-security'
]
const KEEP = new Set([
  'home',
  'about-us',
  'contact',
  'services',
  'portfolio',
  'category-blog',
  'author-listing',
  'featured-articles',
  'tagged-items',
  ...SERVICE_SLUGS
])
model.records = model.records.filter((r) => r.type !== 'pages' || KEEP.has(r.slug))
const pageType = model.types.find((t) => t.name === 'pages')
for (const r of model.records.filter((x) => x.type === 'pages'))
  r.values.view =
    r.slug === 'home'
      ? 'home'
      : SERVICE_SLUGS.includes(r.slug)
        ? 'service'
        : r.slug === 'portfolio' || r.slug === 'category-blog'
          ? 'list'
          : r.slug
const rowOf = (alias) => inventory.content.find((c) => c.alias === alias && c.state === '1')
const imgOf = (row, key) => String(JSON.parse(row.images || '{}')[key] ?? '').split('#')[0]
const addField = (type, name, kind = 'text', extra = {}) => {
  if (!type.fields.some((f) => f.name === name)) type.fields.push({ name, type: kind, ...extra })
}
for (const f of ['summary', 'faq_title']) addField(pageType, f)
addField(pageType, 'banner', 'image')
addField(pageType, 'benefits', 'group', {
  // no picture: the benefit rows print a number (01/02/03) like the source, whose `benefits_img` is never shown (DECISIONS L28)
  fields: [
    { name: 'title', ...text },
    { name: 'desc', ...text }
  ]
})
addField(pageType, 'faq', 'group', {
  fields: [
    { name: 'q', ...text },
    { name: 'a', ...text }
  ]
})
const grp = (o) => Object.values(o ?? {})
// the masthead (title band) texts of the JA Masthead module: one title and description per menu item
const mh = JSON.parse(inventory.modules.find((m) => String(m.id) === '128').params)
const mhRows = mh.menuitem_config.item_id.map((ids, i) => ({
  ids,
  title: mh.menuitem_config.title[i],
  desc: mh.menuitem_config.description[i]
}))
const mhFor = (menuId) => mhRows.find((r) => r.ids.includes(String(menuId)))
const menuIdOf = {
  'about-us': '118',
  contact: '117',
  services: '144',
  portfolio: '120',
  'category-blog': '113',
  'author-listing': '115',
  'featured-articles': '114'
}
for (const r of model.records.filter((x) => x.type === 'pages')) {
  const m = mhFor(menuIdOf[r.slug] ?? '')
  r.values.summary = m?.desc?.trim() ?? mh['default-description']
  if (m && r.slug !== 'home') r.values.title = m.title
}
for (const slug of SERVICE_SLUGS) {
  const rec = model.records.find((r) => r.type === 'pages' && r.slug === slug)
  const row = rowOf(slug === 'cloud-services' ? 'cloud-services' : slug)
  const cj = content.pages.find((p) => p.joomla?.articleId === row.id)
  const f = cj?.joomla?.fields ?? {}
  Object.assign(rec.values, {
    title: decode(row.title).trim(),
    summary: stripTags(row.introtext).trim(),
    body: row.fulltext,
    banner: imgOf(row, 'image_fulltext'),
    faq_title: f['question-title'] ?? '',
    benefits: grp(f.services_benefits).map((b) => ({
      title: b.benefits_title,
      desc: b.benefits_desc
    })),
    faq: grp(f.services_question).map((q) => ({ q: q.question_title, a: q.question_desc }))
  })
  rec.values.icon = imgOf(row, 'image_intro')
  rec.values.sort = String(row.id).padStart(4, '0')
}
addField(pageType, 'icon', 'image')
addField(pageType, 'sort')
// the cards of the Services page and the Home grid also come from the feature items; the service page record keeps its own icon

// the two list pages (Portfolio, News) have a page record of their own, so a customer can hide them from the header
for (const [slug, title, menu] of [
  ['portfolio', 'Portfolio', '120'],
  ['category-blog', 'News', '113'],
  ['author-listing', 'Author Listing', '115'],
  ['tagged-items', 'Tagged Items', '174']
]) {
  if (model.records.some((r) => r.type === 'pages' && r.slug === slug)) continue
  const m = mhFor(menu)
  model.records.push({
    type: 'pages',
    slug,
    locale: 'en',
    status: 'published',
    values: {
      title: m?.title ?? title,
      body: '',
      view: 'list',
      summary: m?.desc?.trim() ?? mh['default-description']
    }
  })
}

// ---- posts
const postType = model.types.find((t) => t.name === 'posts')
for (const f of postType.fields) if (['title', 'excerpt', 'body'].includes(f.name)) f.searchable = true
for (const [name, type] of [
  ['created', 'date'],
  ['author', 'text'],
  ['author_avatar', 'image'],
  ['tags', 'text'],
  ['hits', 'text'],
  ['banner', 'image'],
  ['project_client', 'text'],
  ['project_logo', 'image'],
  ['project_type', 'text'],
  ['project_day', 'text'],
  ['project_link', 'text'],
  ['project_rating', 'text'],
  ['project_lead', 'text'],
  ['project_cta_title', 'text'],
  ['project_cta_desc', 'text'],
  ['project_cta_label', 'text'],
  ['project_cta_link', 'text'],
  ['sort', 'text'],
  ['featured', 'text']
])
  addField(postType, name, type)
addField(postType, 'tasks', 'group', {
  fields: [
    { name: 'title', ...text },
    { name: 'label', ...text }
  ]
})
addField(postType, 'gallery', 'group', {
  fields: [
    { name: 'img', type: 'image' },
    { name: 'alt', ...text }
  ]
})
// the demo article behind the "Blog Detail" menu item (id 7) is a post too
{
  const row = inventory.content.find((c) => c.id === '7')
  if (!model.records.some((r) => r.type === 'posts' && r.slug === row.alias))
    model.records.push({
      type: 'posts',
      slug: row.alias,
      locale: 'en',
      status: 'published',
      terms: { category: ['blogs'] },
      values: { title: decode(row.title).trim(), excerpt: '', body: '', date: row.publish_up, cover: '' }
    })
}
// Featured Articles: the articles the Joomla front page table holds, in its order (the featured flag is the `featured` field: the order, or empty)
const frontOrder = new Map((inventory.content_frontpage ?? []).map((f) => [f.content_id, Number(f.ordering)]))
const byId = Object.fromEntries(inventory.users.map((u) => [u.id, u]))
const avatar = (uid) => {
  const row = inventory.user_profiles.find(
    (p) => p.user_id === uid && p.profile_key === 'profile.user_avatar'
  )
  return row ? String(JSON.parse(row.profile_value)).split('#')[0] : ''
}
const tagsOf = (cid) =>
  inventory.contentitem_tag_map
    .filter((m) => m.type_alias === 'com_content.article' && m.content_item_id === cid)
    .map((m) => inventory.tags.find((t) => t.id === m.tag_id)?.title)
    .filter(Boolean)
    .join('\n')
for (const r of model.records.filter((x) => x.type === 'posts')) {
  const row = inventory.content.find((c) => c.alias === r.slug && c.state === '1')
  if (!row) throw new Error(`no article for post ${r.slug}`)
  const cj = content.posts.find((p) => String(p.joomla?.articleId) === row.id)
  const f = cj?.joomla?.fields ?? {}
  const u = byId[row.created_by]
  Object.assign(r.values, {
    title: decode(row.title).trim(),
    body: `${row.introtext}\n${row.fulltext}`,
    cover: imgOf(row, 'image_intro'),
    banner: imgOf(row, 'image_fulltext'),
    created: row.created,
    author: u?.name ?? '',
    author_avatar: avatar(row.created_by),
    tags: tagsOf(row.id),
    hits: String(row.hits ?? ''),
    project_client: f.client ?? '',
    project_logo: fullPath(f['client-logo'] ?? ''),
    project_type: f.type ?? '',
    project_day: f.day ?? '',
    project_link: f.link ?? '',
    project_rating: f.rating ?? '',
    project_lead: stripTags(f['long-desc'] ?? '').trim(),
    project_cta_title: f['statics-title'] ?? '',
    project_cta_desc: f['statics-desc'] ?? '',
    project_cta_label: f['demo-title'] ?? '',
    project_cta_link: f['demo-link'] ? '/contact' : '',
    tasks: grp(f['portfolio-task']).map((t) => ({ title: t.task_title, label: t.task_label })),
    gallery: grp(f['portfolio-gallery']).map((g) => ({
      img: fullPath(g.gallery_img),
      alt: g.gallery_alt ?? ''
    })),
    featured: frontOrder.has(row.id) ? String(frontOrder.get(row.id)).padStart(4, '0') : '',
    sort: `${String(row.ordering ?? '').padStart(4, '0')}_${row.id.padStart(5, '0')}`
  })
}
{
  const posts = model.records
    .filter((r) => r.type === 'posts')
    .sort((a, b) => String(b.values.date).localeCompare(String(a.values.date)))
  model.records = [...model.records.filter((r) => r.type !== 'posts'), ...posts]
}
// the category taxonomy keeps the Joomla tree; labels are trimmed (the source has " Cloud Services")
for (const t of model.taxonomies.flatMap((x) => x.terms ?? [])) t.label = { en: t.label.en.trim() }

// routes: the pages, the news list at /category-blog, the portfolio and its category lists, every post under its list
const catPath = { blogs: '/category-blog' }
const PORT = [
  'database-security',
  'it-consultancy',
  'app-development',
  'cloud-services',
  'software-development',
  'managed-services'
]
for (const c of PORT) catPath[c] = `/portfolio/${c}`
const KEEP_PATHS = new Set([
  '/',
  '/author-listing',
  '/tagged-items',
  '/about-us',
  '/contact',
  '/services',
  ...SERVICE_SLUGS.map((s) => `/services/${s}`)
])
model.routes = [
  ...model.routes.filter((r) => r.kind === 'page' && KEEP_PATHS.has(r.path)),
  { path: '/category-blog', kind: 'list', type: 'posts' },
  { path: '/portfolio', kind: 'list', type: 'posts' },
  { path: '/featured-articles', kind: 'list', type: 'posts' },
  { path: '/author-listing', kind: 'list', type: 'authors' },
  { path: '/tagged-items', kind: 'list', type: 'posts' },
  ...PORT.map((c) => ({ path: `/portfolio/${c}`, kind: 'list', type: 'posts' }))
]
for (const r of model.records.filter((x) => x.type === 'posts')) {
  const cat = r.terms?.category?.[0]
  const base = catPath[cat] ?? '/category-blog'
  model.routes.push({ path: `${base}/${r.slug}`, kind: 'detail', type: 'posts', slug: r.slug })
}

// ---- authors: the Author listing page (WordPress 1.1.16 ships it as a page of cards: photo, name, title; wp-ja-vega, post 187)
{
  const html = snapshot ? readFileSync(`${snapshot}/author-listing/index.html`, 'utf8') : ''
  const cards = [
    ...html.matchAll(/<div class="author-block author-block-list">([\s\S]*?)<div class="author-about-me">/g)
  ].map((m) => {
    const b = m[1]
    return {
      name: decode(
        stripTags((/<div class="author-name">\s*<a[^>]*>([^<]*)<\/a>/.exec(b) ?? [])[1] ?? '')
      ).trim(),
      title: decode(
        stripTags((/<div class="author-title"><span>([^<]*)<\/span>/.exec(b) ?? [])[1] ?? '')
      ).trim(),
      photo: ((/<img src="([^"#]*)/.exec(b) ?? [])[1] ?? '').replace(/^\//, '')
    }
  })
  if (snapshot && cards.length === 0) throw new Error('no author cards in the snapshot')
  model.types.push({
    name: 'authors',
    mode: 'list',
    label: { en: 'Authors' },
    fields: [
      { name: 'name', ...text },
      { name: 'title', ...text },
      { name: 'photo', type: 'image' }
    ]
  })
  for (const c of cards)
    model.records.push({
      type: 'authors',
      slug: c.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, ''),
      locale: 'en',
      status: 'published',
      values: { name: c.name, title: c.title, photo: c.photo }
    })
}

// ---- menus: the header menu is `primary`; the footer keeps the four columns of the source (DECISIONS L1)
const main = model.menus.find((m) => m.name === 'mainmenu')
const mk = (name, label, items) => ({ name, label: { en: label }, items })
const leaf = (label, path) => ({ label: { en: label }, path })
const blogDetail = model.records.find((r) => r.type === 'posts' && r.values.title.startsWith('Biometrics'))
const fixNews = (it) => ({
  ...it,
  ...(it.path === '/news' ? { path: '/category-blog' } : {}),
  ...(it.children ? { children: it.children.map(fixNews) } : {})
})
const industry = model.menus.find((m) => m.name === 'industry-focus')
const industryItems = (industry?.items ?? []).map((i) => ({ label: i.label.en.trim() }))
model.menus = [
  {
    ...main,
    name: 'primary',
    label: { en: 'Primary' },
    items: main.items.map(fixNews).map((i) => ({
      ...i,
      label: { en: i.label.en.trim() },
      ...(i.children ? { children: i.children.map((c) => ({ ...c, label: { en: c.label.en.trim() } })) } : {})
    }))
  },
  // WordPress 1.1.16 fills Solutions with Typography, Smart Search, Offline Pages, Error Page and Author listing (its nav.solutions, parts/footer.html):
  // this template has the Author listing only (DECISIONS L4)
  mk('footer-solutions', 'Solutions', [leaf('Author listing', '/author-listing')]),
  mk('footer-join-us', 'Join us', [leaf('Careers', '/contact'), leaf('Open Positions', '/contact')]),
  mk('footer-explore', 'Explore', []),
  mk('footer-resources', 'Resources', [
    leaf('Category Blog', '/category-blog'),
    leaf('Featured Articles', '/featured-articles'),
    ...(blogDetail ? [leaf('Blog Detail', `/category-blog/${blogDetail.slug}`)] : [])
  ])
]

// ---- site chrome: header contact row, footer text, copyright, the words the template prints itself
const mod = (slug) => model.records.find((r) => r.type === 'modules' && r.slug === slug)?.values ?? {}
const companyHtml = String(mod('company').content ?? '')
const company = [...companyHtml.matchAll(/<li><span>([^<]*)<\/span>\s*<a href="([^"]*)">([^<]*)<\/a>/g)].map(
  (m) => ({ key: m[1].replace(':', ''), href: m[2], label: decode(m[3]).trim() })
)
const addr = company.find((c) => c.key === 'ADD')?.label ?? ''
const phone = company.find((c) => c.key === 'P')?.label ?? ''
const email = company.find((c) => c.key === 'M')?.label ?? ''
const chromeFields = [
  'title',
  'brand_name',
  'company_title',
  'company_address_label',
  'company_address',
  'company_phone_label',
  'company_phone',
  'company_email_label',
  'company_email',
  'footer_solutions_title',
  'footer_join_us_title',
  'footer_explore_title',
  'footer_resources_title',
  'subscribe_title',
  'subscribe_placeholder',
  'subscribe_button',
  'subscribe_label',
  'copyright',
  'subscribe_form_id',
  'subscribe_unbound_text',
  'skip_label',
  'menu_label',
  'close_label',
  'prev_label',
  'next_label',
  'more_label',
  'read_more',
  'by_label',
  'share_label',
  'not_found_code',
  'not_found_title',
  'not_found_text',
  'not_found_back_label',
  'theme_toggle_label',
  'breadcrumb_home',
  'page_of',
  'more_projects_title',
  'other_services_title',
  'related_title',
  'about_project',
  'the_results',
  'client_label',
  'date_label',
  'type_label',
  'link_label',
  'rating_label',
  'category_label',
  'portfolio_label',
  'services_label',
  'testimonials_label',
  'mega_industry_title',
  'news_title',
  'news_eyebrow',
  'news_button',
  'success_eyebrow',
  'success_title',
  'success_button',
  'header_menu_label'
]
model.types.push({
  name: 'chrome',
  mode: 'single',
  label: { en: 'Site chrome' },
  fields: chromeFields
    .map((name) => ({ name, ...text }))
    .concat([
      { name: 'logo_dark', type: 'image' },
      { name: 'industry_items', type: 'group', fields: [{ name: 'label', ...text }] },
      {
        name: 'mega_cards',
        type: 'group',
        fields: [
          { name: 'img_icon', type: 'image' },
          { name: 'title', ...text },
          { name: 'link', type: 'url' }
        ]
      }
    ])
})
model.records.push({
  type: 'chrome',
  slug: 'chrome',
  locale: 'en',
  status: 'published',
  values: {
    title: 'Site chrome',
    brand_name: 'JA Vega',
    company_title: 'Company',
    company_address_label: 'ADD:',
    company_address: addr,
    company_phone_label: 'P:',
    company_phone: phone,
    company_email_label: 'M:',
    company_email: email,
    footer_solutions_title: 'Solutions',
    footer_join_us_title: 'Join us',
    footer_explore_title: 'Explore',
    footer_resources_title: 'Resources',
    subscribe_title: 'Join 150K+ Designers For Weekly Creative Insights',
    subscribe_placeholder: 'Email',
    subscribe_button: 'Subscribe',
    subscribe_label: 'Email',
    copyright: 'Copyright © {year} {name}. All Rights Reserved.',
    subscribe_form_id: '',
    subscribe_unbound_text: 'This box needs a mailing form to be bound to it.',
    skip_label: 'Skip to content',
    menu_label: 'Menu',
    close_label: 'Close',
    prev_label: 'Previous',
    next_label: 'Next',
    more_label: 'More Articles …',
    read_more: 'Read more',
    by_label: 'By',
    share_label: 'Share:',
    not_found_code: '404',
    not_found_title: 'Page not found',
    not_found_text: 'An error has occurred while processing your request.',
    not_found_back_label: 'Home Page',
    theme_toggle_label: 'Toggle light and dark mode',
    breadcrumb_home: 'Home',
    page_of: 'Page {n} of {total}',
    more_projects_title: 'More Our Projects',
    other_services_title: 'Other Services',
    related_title: 'Related Posts',
    about_project: 'About Project',
    the_results: 'The Results',
    client_label: 'Client',
    date_label: 'Date',
    type_label: 'Type',
    link_label: 'Link',
    rating_label: 'Rating',
    category_label: 'Category',
    portfolio_label: 'Portfolio',
    services_label: 'Services',
    testimonials_label: 'Testimonials',
    industry_items: industryItems,
    mega_cards: megaCards,
    mega_industry_title: 'Industry Focus',
    news_eyebrow: 'Blog & News',
    news_title: 'Latest News, Events & Press',
    news_button: 'View all our blog',
    success_eyebrow: 'Success Stories',
    success_title: 'Showcasing Our Expertise',
    success_button: 'Learn More',
    header_menu_label: 'Primary'
  }
})
// words the components print (accessible names, button labels, messages): one file per author in ingest/words/*.json, `{ "field_name": "English words" }`
{
  const chromeType = model.types.find((t) => t.name === 'chrome')
  const chromeRec = model.records.find((r) => r.type === 'chrome')
  let dir = []
  try {
    dir = readdirSync(new URL('./words/', import.meta.url))
      .filter((n) => n.endsWith('.json'))
      .sort()
  } catch {}
  for (const f of dir)
    for (const [name, value] of Object.entries(
      JSON.parse(readFileSync(new URL(`./words/${f}`, import.meta.url), 'utf8'))
    )) {
      addField(chromeType, name)
      chromeRec.values[name] = value
    }
}
model.records = model.records.filter((r) => r.type !== 'modules')
model.types = model.types.filter((t) => t.name !== 'modules')

// ---- the contact record and the words of its form
{
  const c = inventory.contact_details[0]
  model.types.push({
    name: 'contact',
    mode: 'single',
    label: { en: 'Contact' },
    fields: [
      'title',
      'info_title',
      'info_intro',
      'phone_label',
      'phone',
      'email_label',
      'email',
      'address_label',
      'address',
      'follow_label',
      'heading',
      'intro',
      'name_label',
      'email_field_label',
      'subject_label',
      'message_label',
      'submit_label',
      'required_note',
      'form_id'
    ]
      .map((name) => ({ name, ...text }))
      .concat([
        { name: 'banner', type: 'image' },
        {
          name: 'socials',
          type: 'group',
          fields: [
            { name: 'network', ...text },
            { name: 'title', ...text }
          ]
        }
      ])
  })
  model.records.push({
    type: 'contact',
    slug: 'contact-layout',
    locale: 'en',
    status: 'published',
    values: {
      title: 'Contact',
      info_title: 'Contact Information',
      info_intro: decode(c.misc ?? '').trim(),
      phone_label: 'Call Us 7/24',
      phone: c.telephone || c.mobile || '',
      email_label: 'Make a Quote',
      email: c.email_to || '',
      address_label: 'Location',
      address: [c.address, c.suburb, c.state, c.postcode].filter(Boolean).join(', '),
      follow_label: 'Follow Social:',
      heading: 'Ready to Get Started?',
      intro: 'Send an Email. All fields with an asterisk (*) are required.',
      name_label: 'Name',
      email_field_label: 'Email',
      subject_label: 'Subject',
      message_label: 'Message',
      submit_label: 'Send Email',
      required_note: '*',
      banner: String(c.image ?? '').split('#')[0],
      // the contact's own links (facebook, x-twitter, youtube) point at the vendor's site in the demo: the glyphs stay, the addresses are left empty
      socials: [
        ['facebook', 'Facebook'],
        ['twitter', 'X'],
        ['youtube', 'YouTube']
      ].map(([network, title]) => ({ network, title })),
      form_id: ''
    }
  })
}
model.media = []
model.site = { ...model.site, title: { en: 'JA Vega' }, tagline: { en: '' } }

// ---- SVG pictures: EmDash's media upload refuses `image/svg+xml` (INVALID_TYPE), so every picture field that names an .svg is rasterised
// at four times its size into the webroot's `images/tracy-vega/` (ImageMagick `convert`, transparent ground) and names the PNG instead.
{
  const made = new Map()
  const png = (src) => {
    if (made.has(src)) return made.get(src)
    const out = `images/tracy-vega/${src
      .replace(/^images\//, '')
      .replace(/[^a-z0-9.]+/gi, '-')
      .replace(/\.svg$/i, '')}.png`
    execFileSync('convert', [
      '-background',
      'none',
      '-density',
      '384',
      `${webroot}/${src}`,
      `${webroot}/${out}`
    ])
    made.set(src, out)
    return out
  }
  const walk = (v) => {
    if (Array.isArray(v)) return v.map(walk)
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]))
    if (typeof v !== 'string' || !/^images\/[^<>\s]*\.(svg|jpe?g)$/i.test(v)) return v
    if (/\.svg$/i.test(v)) return png(v)
    // a file named .jpg that is a PNG (the avatar row of the Home hero): carried under its real extension
    if (!existsSync(`${webroot}/${v}`)) return v
    const head = readFileSync(`${webroot}/${v}`).subarray(0, 4)
    if (head[0] !== 0x89 || head[1] !== 0x50) return v
    const out = `images/tracy-vega/${v
      .replace(/^images\//, '')
      .replace(/[^a-z0-9.]+/gi, '-')
      .replace(/\.jpe?g$/i, '')}.png`
    copyFileSync(`${webroot}/${v}`, `${webroot}/${out}`)
    return out
  }
  for (const r of model.records) r.values = walk(r.values)
}

// ---- a scalar field that arrives as a list holds the first non-empty value
for (const r of model.records) {
  const type = model.types.find((t) => t.name === r.type)
  for (const f of type.fields)
    if (f.type !== 'group' && Array.isArray(r.values[f.name]))
      r.values[f.name] = r.values[f.name].find((v) => v) ?? ''
}
console.log(
  `shape-model: ${before} -> ${model.records.length} records, menus: ${model.menus.map((m) => m.name)}`
)
writeFileSync(file, JSON.stringify(model, null, 2) + '\n')
