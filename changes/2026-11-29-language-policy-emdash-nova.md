- **The language policy lists the exact non-English lines of the JA Nova EmDash 0.1.0 port** — Hano (EmDash templates) · `chore/language-policy-emdash-nova` · 2026-11-29
  **Affects:** nobody else. The `language-policy` gate of the port PR (#779) reads the policy from the base branch, so these rows must reach `develop` first, as #740 did for #739.
  **Why / Measured:** 1203 exact-line rows (path, sha256, count), all under `packages/cms/tracy-emdash-theme-nova/`. They break down as follows:
  - 862 are the interface words of the template in the languages Tracy writes (`src/lib/ui-words.ts`).
  - 159 are the customer questionnaire in those languages (`seed/questions.json`).
  - 143 are kit files of the EmDash template skill copied unchanged (`tests/`, `tools/`, `contract/`), held by `check-emdash-kit-sync`.
  - 33 are the word tables of the Forms plugin embed.
  - 6 are personalisation labels, font subsets and source-detection words.

  `scripts/check-language-policy.mjs` on #779 against develop's policy reports at least 200 findings. With these rows it reports 0.
