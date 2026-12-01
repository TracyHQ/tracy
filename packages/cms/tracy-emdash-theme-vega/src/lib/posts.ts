// Posts of the two families of the site: the news articles (category `blogs`) and the portfolio projects (the six project categories),
// the articles of the `posts` collection with one `category` term each (docs/content-model.md).
import { getEmDashCollection, getTermsForEntries } from 'emdash'
import type { Locale } from './i18n'

export interface PostRow {
  id: string
  slug: string
  title: string
  excerpt: unknown
  body: unknown
  date: string
  created: string
  cover: any
  banner: any
  hits: string
  author: string
  authorAvatar: any
  tags: string[]
  project: {
    client: string
    logo: any
    type: string
    day: string
    link: string
    rating: string
    lead: string
    ctaTitle: string
    ctaDesc: string
    ctaLabel: string
    ctaLink: string
    tasks: { title: string; label: string }[]
    gallery: { img: any; alt: string }[]
  }
  category: { id: string; slug: string; label: string } | null
  sort: string
  featured: string
}

/** Every published post with its first category, newest first (ties: the order the seed gave). */
export async function loadPosts(locale: Locale): Promise<PostRow[]> {
  const { entries } = await getEmDashCollection('posts', { locale, status: 'published' })
  const ids = entries.map((e: any) => e.data.id)
  const terms = await getTermsForEntries('posts', ids, 'category', { locale })
  const rows = entries.map((e: any) => {
    const t = terms.get(e.data.id)?.[0] ?? null
    const d = e.data
    return {
      id: d.id as string,
      slug: e.id as string,
      title: d.title as string,
      excerpt: d.excerpt ?? [],
      body: d.body ?? [],
      date: (d.date as string) ?? '',
      created: (d.created as string) ?? '',
      cover: d.cover ?? null,
      banner: d.banner ?? null,
      hits: (d.hits as string) ?? '',
      author: (d.author as string) ?? '',
      authorAvatar: d.author_avatar ?? null,
      tags: String(d.tags ?? '')
        .split('\n')
        .map((x) => x.trim())
        .filter(Boolean),
      project: {
        client: (d.project_client as string) ?? '',
        logo: d.project_logo ?? null,
        type: (d.project_type as string) ?? '',
        day: (d.project_day as string) ?? '',
        link: (d.project_link as string) ?? '',
        rating: (d.project_rating as string) ?? '',
        lead: (d.project_lead as string) ?? '',
        ctaTitle: (d.project_cta_title as string) ?? '',
        ctaDesc: (d.project_cta_desc as string) ?? '',
        ctaLabel: (d.project_cta_label as string) ?? '',
        ctaLink: (d.project_cta_link as string) ?? '',
        tasks: Array.isArray(d.tasks) ? d.tasks : [],
        gallery: Array.isArray(d.gallery) ? d.gallery : []
      },
      category: t ? { id: t.id as string, slug: t.slug as string, label: t.label as string } : null,
      sort: (d.sort as string) ?? '',
      featured: (d.featured as string) ?? ''
    }
  })
  return rows.sort((a: PostRow, b: PostRow) =>
    a.date < b.date ? 1 : a.date > b.date ? -1 : a.slug < b.slug ? -1 : 1
  )
}

/** A project (portfolio) post lives in one of the six project categories; a news article in `blogs`. */
export const isProject = (p: Pick<PostRow, 'category'>) => Boolean(p.category && p.category.slug !== 'blogs')

/** The address of a post: `/category-blog/<slug>` for a news article, `/portfolio/<category>/<slug>` for a project (the model's routes). */
export const postPath = (p: Pick<PostRow, 'slug' | 'category'>) =>
  p.category && p.category.slug !== 'blogs'
    ? `/portfolio/${p.category.slug}/${p.slug}`
    : `/category-blog/${p.slug}`
