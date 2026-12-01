// A business name held because its own marks give another name, while every name begins with one mark (dev 30/11/2026,
// `Ca-men` in Nha Trang): the site went by "Restaurant in Nha Trang" and was labelled `restaurant-in-nha`. The product
// owner decided (01/12/2026): the site goes by the mark every name shares; the full name still waits for the owner.
// The business around them is the fictional Harbour Sport Club fixture.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import * as domain from '../domain/index.mjs'
import { renderBriefMarkdown } from '../domain/brief.mjs'
import { withheldLines } from '../domain/agent-prompt.mjs'
import { heldSharedMarkOf, siteBusinessOf, siteNameOf } from '../domain/held-name.mjs'
import { sharedMarkOf } from '../domain/name-mark.mjs'
import { makeSiteBrief } from '../src/brief-research.js'

// "Ca-men - Com ca bien", its logo's words and its Facebook display name, as the dev research read them, written
// without their accents here (this tree's public text is English); the app's label test keeps them
// (`apps/tracy-web/test/wo-site-label-brand.test.mjs`).
const CHOSEN = 'Ca-men - Com ca bien'
const MARK = 'Ca-men'
const LOGO_TEXT =
  'Ca - Men Local Bistro Nha Trang +84 3888 06468 Goi Ca Mai Com Gia Dinh Mon Nhau Doc La 04 De Po'
const FACEBOOK_NAME = 'Ca men - Com ca bien Nha Trang'

test('the mark every other name begins with, as the held name writes it', () => {
  assert.equal(sharedMarkOf(CHOSEN, [LOGO_TEXT]), MARK)
  assert.equal(sharedMarkOf(CHOSEN, [{ name: LOGO_TEXT }]), MARK)
  assert.equal(sharedMarkOf('Harbour | Sport Club', ['Harbour Hotel']), 'Harbour')
})

test('no shared mark: another brand, a word that only begins alike, a short mark, no other name', () => {
  assert.equal(sharedMarkOf('Bien Xanh - Hai san', ['Harbour Hotel']), null)
  assert.equal(sharedMarkOf('Harbour | Sport Club', ['Harbourside Hotel']), null)
  assert.equal(sharedMarkOf('Pho | Bistro', ['Pho Hoa']), null)
  assert.equal(sharedMarkOf(CHOSEN, [LOGO_TEXT, 'Harbour Hotel']), null)
  assert.equal(sharedMarkOf(CHOSEN, []), null)
  assert.equal(sharedMarkOf(CHOSEN, undefined), null)
  assert.equal(sharedMarkOf(null, [LOGO_TEXT]), null)
})

test('a held name with no separator has no mark: where its brand ends is unknown', () => {
  assert.equal(sharedMarkOf('Harbour Sport Club', ['Harbour Hotel']), null)
  assert.equal(sharedMarkOf('Saigon Kitchen', ['Saigon Bistro']), null)
  // Not even when another name begins with the whole held name: that would print the name the owner must confirm.
  assert.equal(sharedMarkOf('Harbour Sport Club', ['Harbour Sport Club Marina']), null)
})

const HSC = JSON.parse(
  readFileSync(new URL('./fixtures/sub-trade/harbour-sport-club.json', import.meta.url), 'utf8')
)
const FB = 'https://www.facebook.com/camen.fictional'

function briefOf({ chosen = CHOSEN, logoText = LOGO_TEXT, opportunity = HSC.opportunity } = {}) {
  const profile = {
    ...HSC.profile,
    name: chosen,
    nameCheck: { name: chosen, state: 'agreed', current: chosen, suggested: chosen },
    nameClaims: [
      { source: 'google', name: chosen, via: 'name' },
      { source: 'facebook', name: FACEBOOK_NAME, via: 'name' }
    ],
    links: [FB]
  }
  const logo = {
    mediaId: HSC.brand.logoResearch.chosen.mediaId,
    via: 'social-profile',
    readsAs: logoText,
    showsName: true,
    source: 'facebook'
  }
  return makeSiteBrief(
    domain,
    {
      profile,
      brand: { ...HSC.brand, logoResearch: { ...HSC.brand.logoResearch, chosen: logo } },
      sources: [{ source: 'facebook', ref: FB, status: 'complete', reason: null, coverage: { fetched: 3 } }],
      media: HSC.media,
      posts: HSC.posts
    },
    { opportunity, madeAt: HSC.madeAt }
  )
}

/** Every string in a value, with its path. */
function strings(value, path = '', out = []) {
  if (typeof value === 'string') out.push([path, value])
  else if (Array.isArray(value)) value.forEach((v, i) => strings(v, `${path}[${i}]`, out))
  else if (value && typeof value === 'object')
    for (const [k, v] of Object.entries(value)) strings(v, path ? `${path}.${k}` : k, out)
  return out
}

test('the real case: the name stays held, and the site goes by the mark every name shares', () => {
  const brief = briefOf()
  // The conflict, the held fact and its Missing entry are as before.
  const fact = brief.facts.find((f) => f.field === 'name')
  assert.equal(fact.onSite, false)
  assert.deepEqual(fact.reasons, ['name-differs-from-own-marks'])
  const missing = brief.missing.find((m) => m.field === 'name')
  assert.deepEqual(
    missing.otherNames.map((n) => n.name),
    [LOGO_TEXT]
  )
  assert.ok(missing.withheld.some((w) => w.values.includes(CHOSEN)))
  // The name the site goes by is the mark, everywhere a reader takes it from.
  assert.equal(heldSharedMarkOf(brief), MARK)
  assert.equal(siteNameOf(brief), MARK)
  assert.equal(siteBusinessOf(brief).name, MARK)
  assert.equal(brief.business.name, MARK)
  assert.equal(brief.brand.name, MARK)
  assert.deepEqual(brief.brand.nameHeld, { missing: 'name', reasons: ['name-differs-from-own-marks'] })
  const home = brief.sitemap.find((p) => p.slug === 'home')
  assert.ok(home.seo.title.startsWith(`${MARK} | `), home.seo.title)
  assert.ok(home.seo.description.startsWith(`${MARK}, `), home.seo.description)
  assert.ok(brief.acceptance.some((l) => l.includes(`only as ${JSON.stringify(MARK)}`)))
  assert.match(missing.why, /so the site goes by "Ca-men" and writes neither full name/)
  // 🔒 The full held name stays only where the brief marks it held; the logo's words also where the logo is read.
  for (const [path] of strings(brief).filter(([, s]) => s.includes(CHOSEN)))
    assert.match(path, /^(facts\[\d+\]|missing\[\d+\])\./, `held name at ${path}`)
  for (const [path] of strings(brief).filter(([, s]) => s.includes(LOGO_TEXT)))
    assert.match(path, /^(facts\[\d+\]|missing\[\d+\]|brand\.logoResearch)\./, `logo name at ${path}`)
})

test('the real case in the markdown brief and the agent prompt: the mark, never a full name', () => {
  const brief = briefOf()
  const md = renderBriefMarkdown(brief)
  assert.equal(md.split('\n')[0], `# Site brief: "${MARK}" (business name withheld)`)
  assert.match(
    md,
    /- Name: withheld until the owner confirms it \(see Missing: name\); the site goes by "Ca-men", the mark/
  )
  assert.match(md, /- Name: "Ca-men" only, the mark every name shares, while the business name is held/)
  const lines = withheldLines(brief)
  assert.ok(
    lines.some((l) => l.includes(`writes ${JSON.stringify(MARK)}, the mark every withheld name begins with`))
  )
})

test('counter-case: names that share no mark keep the neutral identity', () => {
  const brief = briefOf({ logoText: 'Harbour Hotel Nha Trang' })
  assert.equal(brief.facts.find((f) => f.field === 'name').onSite, false)
  assert.equal(heldSharedMarkOf(brief), null)
  assert.equal(brief.brand.name, null)
  const title = brief.sitemap.find((p) => p.slug === 'home').seo.title
  assert.equal(brief.business.name, title)
  assert.equal(siteNameOf(brief), title)
  assert.ok(!title.includes(MARK), title)
  assert.ok(!brief.acceptance.some((l) => l.includes(MARK)))
  assert.ok(!withheldLines(brief).some((l) => l.includes('the mark every withheld name begins with')))
  assert.match(renderBriefMarkdown(brief), /- Name: none while the business name is held/)
})

test('counter-case: a name the owner held stays unnamed, mark or not', () => {
  const first = briefOf()
  const fact = first.facts.find((f) => f.field === 'name')
  const opportunity = {
    ...HSC.opportunity,
    candidate: {
      ...HSC.opportunity.candidate,
      factOverrides: { [fact.id]: { onSite: false, at: '2026-12-01T09:00:00.000Z' } }
    }
  }
  const brief = briefOf({ opportunity })
  assert.equal(brief.facts.find((f) => f.field === 'name').decidedBy, 'owner')
  assert.equal(heldSharedMarkOf(brief), null)
  assert.equal(brief.brand.name, null)
  assert.ok(!siteNameOf(brief).includes(MARK))
})

test('a brief saved before the mark keeps the neutral identity its stored SEO title and brand give', () => {
  const made = briefOf()
  const neutral = 'Gym in Dubai'
  const saved = {
    ...made,
    business: { ...made.business, name: neutral },
    brand: { ...made.brand, name: null },
    sitemap: made.sitemap.map((p) => (p.slug === 'home' ? { ...p, seo: { ...p.seo, title: neutral } } : p))
  }
  assert.equal(heldSharedMarkOf(saved), null)
  assert.equal(siteNameOf(saved), neutral)
  assert.equal(siteBusinessOf(saved).name, neutral)
  const md = renderBriefMarkdown(saved)
  assert.equal(md.split('\n')[0], `# Site brief: "${neutral}" (business name withheld)`)
  assert.match(md, /- Name: none while the business name is held/)
  assert.ok(!withheldLines(saved).some((l) => l.includes('the mark every withheld name begins with')))
})
