/**
 * The look of a page section's wrapper: its top and bottom space and its background band.
 *
 * Template design, not content: in the Joomla source these are module parameters (`top-space`, `bottom-space` of
 * `html/layouts/chromes/t4section.php`) and the section position's chrome, read from the rendered pages of the source; the CMS
 * entries do not carry them. The keys are section slugs (`src/lib/page-layout.json` `sections`). The spacing comes from
 * `page-layout.json` (`info.spacing`) and is passed in; only the background is tabled here.
 *
 * `sectionWrap(slug, info)` returns the classes of the wrapper every section prints around its content:
 *
 *   vg-mod vg-top-large vg-bottom-large vg-bg-wash
 */

export type Bg = 'normal' | 'wash' | 'ink' | 'band'

/** Background band of each section slug, as the source renders it (`wash` = the pale blue wave band). */
export const SECTION_BG: Record<string, Bg> = {
  'home-testimonials': 'wash',
  'home-team': 'wash',
  'testimonials-bottom': 'wash',
  'about-team': 'normal',
  'about-partners': 'band',
  'home-stats': 'ink'
}

export interface SectionInfoLike {
  spacing?: { top?: string | null; bottom?: string | null }
}

export interface SectionStyle {
  top: string
  bottom: string
  bg: Bg
  /** The class string of the wrapper. */
  wrap: string
}

export function sectionStyle(slug: string, info?: SectionInfoLike | null): SectionStyle {
  const top = info?.spacing?.top || 'blank'
  const bottom = info?.spacing?.bottom || 'blank'
  const bg = SECTION_BG[slug] ?? 'normal'
  return { top, bottom, bg, wrap: `vg-mod vg-top-${top} vg-bottom-${bottom} vg-bg-${bg}` }
}

/** Shorthand: the wrapper class string of a section. */
export const sectionWrap = (slug: string, info?: SectionInfoLike | null): string =>
  sectionStyle(slug, info).wrap
