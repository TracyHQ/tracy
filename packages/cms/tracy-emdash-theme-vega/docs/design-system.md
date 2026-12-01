# Design system

Read ../AGENTS.md. Preserve the source design and provenance (`PROVENANCE.md`). Storefront Tailwind/reset stays outside the EmDash admin and Tracy/dsh UI: `src/styles/global.css` is imported only by `src/layouts/Base.astro`. Edit source, never `dist/`; a CSS or component change shows in `astro dev` at once, a built site needs `pnpm build` and a restart.

- Tokens: `src/styles/tokens.css` (`@theme` colours, fonts, the dark-mode palette of the source). Every colour reads a Design-system role first (`var(--ds-c-..., <template value>)`), so a worn system changes the site and an unworn one leaves it exactly as designed.
- Styles: `src/styles/global.css` (base, container, buttons), `chrome.css` (header, mega panels, off-canvas menu, footer, 404), `blocks.css` (the Home and shared sections), `pages.css` (title band, lists, article, service, project, contact); class prefix `vg-`; no reset, focus is a 1 px outline, never a halo.
- Theme: light and dark, selected by `html[data-theme="dark"]` (`@custom-variant dark` in `global.css`). `Base.astro` resolves it before first paint from `?theme=`, then the visitor's choice in `localStorage` key `tracy-vega-theme`, then the OS preference; the switch is `src/components/site/ThemeToggle.astro`. The header, the hero band and the footer are dark in both themes.
- Fonts: `src/fonts.json` + `src/fonts/` (Inter Tight 400/500/600/700, local files, OFL notice in `src/fonts/OFL.txt`).
- Components: Astro components in `src/components/blocks` and `src/components/site`; `components.json` is the shadcn configuration but `src/components/ui/` holds no primitives. Interactive parts are small scripts inside their components (mega panels and off-canvas menu in `Header.astro`, the hero slides in `Hero.astro`, carousels and the questions list in `src/lib/carousel-client.ts`, theme toggle); React is registered in `astro.config.mjs` for the Forms plugin's embed.
- Worn Design system: `SITE_DATA_DIR/ds-slot.css` is read per request by `src/lib/ds-slot.ts` and injected by `Base.astro`; no rebuild is needed to switch systems.

## How the template reads a system

Read order for every value: the system's role variable first, the template's own value as the fallback, written `var(--ds-…, <template value>)`. With no system worn no `--ds-*` variable is defined anywhere in the site, so every rule computes to the template's own value and the default look is unchanged. The slot contract is `packages/design/tracy-ds-slot/templates/emdash-tracy-vega.json`; `role-scan.mjs packages/cms/tracy-emdash-theme-vega --check` must report 0 unresolved.

- Colours: `tokens.css` maps each `--color-*` token onto its role (`--color-bg` reads `--ds-c-bg`, `--color-accent` reads `--ds-c-accent`, …), light and dark halves alike; the stylesheets use the `--color-*` tokens. A few rules read a role directly: the focus outline (`--ds-c-focus-ring`), the required-field mark of the contact form (`--ds-c-danger-text`), the dashed separators of the feature list, the news list and the mega-menu posts (`--ds-c-border-soft`, falling back to `--color-line`), the off-canvas panel (`--ds-c-ink`, `--ds-c-on-ink`, own black and white), the dark-mode benefit numerals (`--ds-c-accent-text`, own `#5b9dff`, as the source's `css/darkmode.css`), and the amber kickers on the dark header, hero and off-canvas menu (`--ds-c-accent-on-ink`, then the template's `--color-warn`).
- Type: `--ds-font-display` and `--ds-font-body` in `tokens.css`; the display titles (`.vg-masthead-title`, `.vg-hero-title`) read `--ds-size-display` (`--ds-size-display-phone` from 767 px down on the title band, 575 px down on the hero), `--ds-leading-display`, `--ds-tracking-display` and `--ds-weight-display`; the base headings and the section, card, split, call-to-action and news titles read `--ds-weight-heading`; buttons `--ds-weight-button`; the body `--ds-weight-body`.
- Corners: cards, panels, banners and pictures in cards read `--ds-card-radius`; buttons, the pager, the share buttons, the carousel arrows, the menu toggle and the back-to-top tab read `--ds-btn-radius`; the subscribe and contact fields read `--ds-input-radius`; tags, the category label, the page counter and the carousel dots read `--ds-pill-radius`. Each keeps the template's own value (4, 6, 8, 16, 800 px or 50 %) as the fallback.

## What is kept

Literals with no design role carry a `/* ds-keep: <reason> */` comment (or are kept by the scanner's own rules) and are the same under every system:

- the brand colours of the social networks (share buttons, contact page);
- the frosted layers over photographs: the success-story panel (dark translucent ground, white words) and the team name plate (white translucent ground, dark words); both are also in the contract's `paletteKeep`;
- the white chevron on the accent back-to-top square;
- neutral black shadows and scrims (mega panel, floating chips, off-canvas backdrop);
- circle and pill geometry (dots, avatars, round icon grounds, the theme toggle) and the 1 px rounding of the 2 px menu bars;
- colours inside pictures (`url()` data images).

## Roles the template does not use

Declared with `/* ds-not-used: … — <reason> */` at the top of `src/styles/global.css`, which the scanner reads as handled:

- `--ds-c-disabled-bg`, `--ds-c-disabled-fg`: a disabled button or field is drawn at reduced opacity; it has no ground or text colour of its own.
- `--ds-c-success`, `--ds-c-success-bg`, `--ds-c-success-text`, `--ds-c-danger`, `--ds-c-danger-bg`, `--ds-c-info`, `--ds-c-info-bg`, `--ds-c-info-text`, `--ds-c-warn-bg`, `--ds-c-warn-text`: the site draws no status message, badge or band. The form status line is neutral text, and the only status colours are the review stars (`--ds-c-warn`) and the required-field mark (`--ds-c-danger-text`).

## Heading sizes and words on photographs (measured under 15 systems)

- `.vg-main-title` and `.vg-cta-title` read `--ds-size-heading` (and `--ds-size-heading-phone` from 767 px down) with the template's own pixel size as the fallback, so section headings take the size of the worn system and keep their rank.
- Words printed on a photograph (the header phone label over the overlapped masthead, the hero avatars' caption) read `--ds-c-on-ink` with the template's warm colour as the fallback; the ordinary header and the off-canvas menu read accent-on-ink.
