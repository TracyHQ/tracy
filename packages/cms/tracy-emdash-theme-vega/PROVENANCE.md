# Provenance — what this template is made of

| Part | Source | License / status |
|---|---|---|
| Design, copy, layout | JoomlArt "JA Vega" Joomla 6 quickstart `quickstart/ja-vega/j6` 1.0.10 (Joomla 6.1.1, template `ja_vega`), stood up locally from its webroot and database files; page list, sizes and colours measured from the rendered site (`qa.contract.json`) | © JoomlArt (J.O.O.M Solutions Co., Ltd.). Released under GPL-2.0-or-later by the copyright holder on 26/10/2026 (grant of Lee, owner of JoomlArt, for JoomlArt's templates and quickstart content in the Tracy repository, dated 26/10/2026, recorded in that repository's `docs/licensing.md`). This port is released under GPL-2.0-or-later (`LICENSE`) |
| Demo pictures (`seed/media/`) | the `images/**` files of the same release, keyed by source path in `seed/media-map.json` | the same pictures JoomlArt ships in its own released quickstarts of this template |
| Source mirror (not shipped) | `source/snapshot`; `source/snapshot-SHA256SUMS` lists every file's sha256 | reference only |
| EmDash | `emdash@1.1.0` and `@emdash-cms/*` from npm | MIT |
| Astro, Tailwind, React | npm, exact pins in `package.json` and `pnpm-lock.yaml` | MIT |
| Fonts | Inter Tight (OFL), the files of the source's own Google Fonts request, to be placed under `src/fonts/` (P3) | OFL-1.1 |
| `tools/mint-admin.cjs` | copy of the Tracy fleet script `mint-agent-admin.cjs`, default DB path changed | Tracy |
| `tools/*` (generic) | kit of the `tracy-emdash-template` skill | Tracy |
| `tools/forms.json`, `src/**`, `ingest/**`, `seed/questions.json` | written for this template | Tracy, GPL-2.0-or-later |

No customer data, submissions, tokens or database files are part of the package (`.gitignore`).

## Back-to-top chevron (L14, session 5)

The chevron in the back-to-top tab (`src/components/site/Footer.astro`) is the outline of the `chevron-down` glyph of Font Awesome 4.7.0, Copyright Dave Gandy, SIL Open Font License 1.1 (https://openfontlicense.org/), flipped to point up. It is the same SVG path the WordPress port ships in `wp-content/themes/wp-ja-vega/assets/css/wp-ja-vega.css` (the `.jv-back-to-top::before` rule, "1.1.8 (1)"), where `readme.txt` records the licence. No font file is shipped.

## Dark review badge (L19, session 7)

`seed/media/images/joomlart/clients/vote-dark.png` is derived by `tools/make-dark-badge.mjs` from `seed/media/images/joomlart/clients/vote.png` (the same picture the release ships): every coloured pixel (the Google G, the Clutch red, the stars) is unchanged, the neutral pixels (the words and the Clutch wordmark) are set to the page's light text colour with their own alpha, and the white box behind "5.0" is made transparent with its blue words a lighter blue. No new third-party file and no filter; it carries the licence terms of the original, which JoomlArt ships in its released quickstart. Re-run the tool after replacing `vote.png`.
