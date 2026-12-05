# Content and owner decisions

Read ../AGENTS.md. Missing PDFs, URLs, legal text or business facts remain explicit
gaps; do not fabricate replacements. Distribution price is distinct from license terms.
Keep seed changes separate from targeted edits to an installed customer's site.

## Provenance

| Material | Origin | Status |
| --- | --- | --- |
| Design (layout, colours, type scale) | JA Kinetic Joomla 6 quickstart 1.0.0 by JoomlArt | Re-implemented from measurements of the rendered site; no PHP, CSS, JS or SVG copied |
| Demo text, menus, sections, 240 posts | the quickstart database | Imported through the neutral site model (`seed/site-model.json`) |
| Images (post covers, people photos, hero/query panel images, bento chart) | the quickstart `images/` folder | Copied into `seed/media/`; GPL-2.0-or-later (JoomlArt grant, 26/10/2026) |
| Fonts | Space Grotesk, IBM Plex Sans, JetBrains Mono (Google Fonts) | SIL Open Font License |
| Icons | lucide (`lucide-react`) | ISC licence |

## Licence

The template files of the source used to carry two conflicting licence statements: the section layouts
said "Copyrighted Commercial Software … may not be redistributed", while its `templateDetails.xml` declared
GNU/GPLv3. JoomlArt, the copyright holder, released the design, the demo content, the quickstart images and
this port under GPL-2.0-or-later on 26/10/2026. `package.json` says `GPL-2.0-or-later` and `LICENSE` holds
the text.

## Owner decisions still open

- The newsletter confirmation text uses the Forms plugin default.
- Authors are names on posts; there are no author profiles (bio, photo) beyond the team section.

## Owner decisions of 2026-12-04

- **Buttons that named account pages** ("Start free", "Start 14-day trial", "Contact sales", "Sign in", "See open roles", the
  `helix init` chips, the integration cards and the footer "Status" link) have no page to lead to: the template builds no
  accounts. Every such `#` link in `seed/site-model.json` and `seed/seed.json` points to the Contact page,
  `/company/contact`. Where a section reads the link gate (`link-gate.ts`: hero, call to action, pricing, FAQ support, HelixQL split), a link to a page the customer unticked is not drawn, so a site whose Contact page is
  unticked shows no such button. The menu's group headers keep `#`: they open a submenu, they lead nowhere by design.
- **Small labels set in the code face** (eyebrows, tags, meta lines, links): under a design system that states a code face
  they keep it; under one that states none they read the system's body face. The template reads `--k-label-font`, which the
  slot writes (`fontVars.label` of the slot contract `emdash-tracy-saas.json` in the Tracy repository, not shipped). Code
  blocks, the terminal panels and their ticker read `--ds-font-mono`: the system's code face when it states one, else a
  generic monospace; with no system worn, the template's own JetBrains Mono.
- **The legal pages** (privacy-policy, terms-of-service) keep the template's own text, as Tracy Business does; only the demo
  company's name changes (`rewrite` with `keep: true` in `seed/personalize.json`).

- **Account pages are not built:** the source's login, registration, profile and password pages have no counterpart (EmDash has
  no public accounts); buttons that pointed at them lead to the Contact page (first decision above).
- **The footer RSS button is left out** and the footer keeps its two social buttons. The source's third button links to Joomla's
  category feed (`/index.php?option=com_content&view=category&id=22&format=feed&type=rss`). Reason: the template has no feed
  route, so a button would lead nowhere; a feed route is a feature the template does not have.

## Owner decisions of 2026-12-05

- **The brand mark stays the template's own pulse line** in the header and in the footer, instead of the source's leaf glyph.
  Reason: the mark is the template's identity (`src/components/site/Header.astro`, `Footer.astro`) and a customer replaces it
  with their own logo (the `logos` profile of the design slot), so the source's glyph, a quickstart image, is not carried over.
  The visual-review notes that flag the difference (basis `source:`, any page and width) close on this decision; the
  contract records it as `design.exceptions` (`kind: owner-decision:brand-mark`, contract revision 10).
- **On a phone every terminal and mock-up window is scaled whole to the column, with no sideways scroll,** as the source does:
  the home and landing hero terminals, the "Unified telemetry" card of the platform grid and the `query.hxql` window. Reason: an
  illustration, scaled whole as in the source; each one is a picture, not copy, so the text inside it gets small and that is
  accepted. Notes that flag the small text, or the whole picture instead of a readable cut, close on this decision; the contract
  records it as `design.exceptions` (`kind: owner-decision:phone-mockups`, contract revision 11).
- **Nine differences from the source stay as the template's own layout** (the first six decided on 2026-12-05 after build r20, the last three the same day after build r21). Reason: the template's own layout, differences at pixel
  level that a customer does not need to match the source. The decision covers exactly these and nothing broader:
  1. the three pricing plan cards use the page width (1176px at 1440) while the pricing heading, the "Every plan includes" box and
     the compare table sit in the narrower reading column;
  2. the "Every plan includes" list wraps between items, so a wrapped line starts without a separator dot;
  3. the large testimonial card on the home and landing pages centres the quote and its author as one block (the source pins the
     author to the bottom of the card);
  4. the blog and archive pager is the compact one (page numbers with an ellipsis, no first and last buttons);
  5. the blog Browse strip lists the tag chips after the categories and wraps onto a second row (the source lists only the
     categories in one row that scrolls);
  6. at 768 and 390 the home "Tiered retention" and "SOC 2 & SSO" cards stack the icon above the title, like the other small
     cards (the source puts the icon beside the title at those widths); at 1440 the icon sits beside the title, as in the source;
  7. the empty search page (no query) shows a blank band of about 90px between its head and the footer, because the main block
     grows so that the footer sits at the window bottom on every short page (the source's footer follows its head directly);
  8. at 768 the landing page keeps its two-column platform set, so the "Unified telemetry" tile carries its faded trend line
     (the source stacks the three tiles without the line);
  9. at 768, in light and in dark, the landing "Built for the pager" card title "Five-minute MTTR" wraps to two lines beside its
     icon, so its description starts about 30px lower than the other two (the source wraps the same title, so this is not a
     difference from the source).
  Notes that flag exactly one of these differences close on this decision; a note about anything else on those pages does not.
  The contract records it as `design.exceptions` (`kind: owner-decision:pixel-differences`, contract revision 14; the `match` of the three 2026-12-05 exceptions is anchored to the
  exact elements each decision names, `^a\.k-brand$`, `^div\.(hero-visual|split-panel|tile-media)$` and the element patterns of this list).

## Accepted source features of 2026-12-04

Recorded in `qa.contract.json` (revision 9) where the visual gate reads them. Each was compared with the saved source page served
at the same width.

- **A 3px primary rule on the left of a quote** (the About quote, a quote in an article body) is the source's own:
  `.acm-prose-quote .hx-prose-quote` and `.hx-article .hx-prose blockquote` both set `border-left: 3px solid var(--primary)`.
  Two `scan:bright-border` exceptions (`figure.quote`, `blockquote.`) cite this section. The earlier exceptions for state accents
  (the popular plan, the current page, the selected tag) are of the same kind.
- **The source's footer and header modules are not recoloured by its Blueprint and Signal pages.** `body.site-blueprint` and
  `body.site-signal` recolour the content bands and buttons; the footer keeps the Terminal tint (on the Blueprint page its
  background is `rgb(242,245,238)` against the template's `rgb(243,244,248)`). The template's chrome follows the direction. The
  footer pairs on both pages, and the nav link and wordmark pairs on Signal, are left out of the two-sided parity of those two pages
  only; they stay on the Terminal home and on every inner page, and every content pair of the two pages is still compared.
- **The connectors' marks** on Integrations are `<img>` of a 20px SVG with a fixed lime stroke in the source and inline SVG in the
  direction's accent in the template, so that a design system recolours them. They are icons named by the data (`item_icon`), not
  pictures, so the page's picture count is declared data-driven (`images: placeholders`; a placeholder still fails).

## Language

English only. Words on screen come from the CMS; short UI labels of the blog chrome (pagination, counts)
and the 404 page are template text in the views.
