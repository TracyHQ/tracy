- **The language policy lists the exact non-English lines of the JA Morgan EmDash 0.1.0 port** — Hano (EmDash templates) · `chore/language-policy-emdash-morgan` · 2026-11-30
  **Affects:** nobody else. The port PR (#778) has a `language-policy` gate that reads the policy from the base branch, so these rows must reach `develop` first, as #780 did for #779.
  **Why / Measured:** This adds 1209 exact-line rows (path, sha256, count) and 1 object row, all under `packages/cms/tracy-emdash-theme-morgan/`. The line rows break down as follows:
  - 862 are the interface words of the template in the languages Tracy writes (`src/lib/ui-words.ts`).
  - 162 are the customer questionnaire in those languages (`seed/questions.json`).
  - 143 are kit files of the EmDash template skill copied unchanged (`tests/`, `tools/`, `contract/`), held by `check-emdash-kit-sync`.
  - 33 are the word tables of the Forms plugin embed.
  - 9 are personalisation labels, font subsets and source-detection words.

  The object row is a demo testimonial photo whose bytes the checker cannot classify as media (`seed/media/images/joomlart/testimonials/item-4.jpg`). Checked against the port commit, develop's policy gives 1242 findings; with these rows it gives 0.
