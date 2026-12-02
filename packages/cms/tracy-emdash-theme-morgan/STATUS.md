# STATUS — tracy-morgan (JA Morgan → EmDash)

Version 0.1.0, unreleased, nothing pushed. Sessions 1 and 2 ended at their time limits. Evidence lives outside the repository.

## Session 9 (what the dev Road found after the release)
- Fixed at the source, in one commit: the demo image build (Dockerfile copies `patches/`), customize LANG-2 (fixture family names), content-coverage labels R5 and R8 (roles and markup, no pixel changed), kit gaps (logo spot read from the text lockup; sparse rows accepted with the source measurement) and the kit re-cut and approved again (same 10 errors). Details in DECISIONS D32 and the PR text.

## Session 8 (Contact at 768, button arrow, kit approved, chain on the final tree)
- Contact band at 768 matches the source (150 px band, cards 254 px tall); the form button arrow is a drawn mask, so no glyph falls back to another font. The kit was re-cut twice with the same 10 EmDash-inherent errors, 41 lists, `notListed` 253, `kit-sections-check` 0, and approved by `hano-xbt` each time.
- Final chain on pack-15 (contract revision 52): Fast Gate `fg-61` pass; four stage runs read (the six `en-search` tiles fresh, the rest carried from `fg-61` by tile path and shot hash), 0 notes; forms, admin round trip, recovery and security pass; independent verifier all PASS; ten receipts; `qa.mjs` 16/16. Release cut with `--tag tracy-morgan/emdash-0.x` from a fresh clean install, with `tracy_setting.json`, `design-system-roles.json` (unresolved 0) and `SHA256SUMS`; coverage on the released zip 0 unaccepted holes; readiness 0 FAIL; `road-precheck --stage release` CLEAR. Tokens did not change, so the palette stands.
- Repo gates: `turbo-config` in the pull-request mode (`--structure-only`) passes. `pnpm build:check` on this machine fails on `tests` and the local-mode `turbo-config` only for reasons outside this package: PHP here lacks `mbstring`, `dom` and `simplexml` (WordPress and Joomla suites), one suite flaked under load and passes alone, and the local-mode `turbo-config` hashes this package's ignored `source/snapshot/` and `.astro/` folders.

## Session 7 (kit approved; release evidence redone after comment-only edits)
- The kit is approved (approval in `contracts/0.1.0/template-kit.json`). Comments quoting non-English words were put in backticks for the language gate, which changed the shipped pack, so the evidence was redone on that pack: Fast Gate pass, receipts, `qa.mjs` 16/16, release re-cut with settings and roles files, coverage, design-system measurement, readiness 0 FAIL, pre-check CLEAR. What follows is the session before, kept for the record.

## Session 6 (release evidence on the re-cut tree)
- Pack-11 from the committed tree (chain-11), clean install, Fast Gate `fg-44` pass; its reads and those of the four stage runs `z-*` are carried by tile path and shot hash from the signed runs (all 63 tiles byte-identical, 0 changed), so no new lens round was needed. Ten receipts in `reviews-11/`; `qa.mjs` full 16/16 (`chain-11/qa.2`). Independent verifier on pack-11: all tasks PASS (`indep6/report.md`).
- Release `chain-11/release.2` (tag `tracy-morgan/emdash-0.x`, cut from a fresh clean install `chain20-site`) with `tracy_setting.json` and `design-system-roles.json` (unresolved 0). Content coverage measured last on a clean install of the released zip: 0 unaccepted holes. Design system re-measured there (flow 64/64, preview light and dark); readiness 46 PASS, 0 FAIL; `road-precheck --stage release`: CLEAR.
- Left: the owner approves the kit; then the PR and the publish step.

## Session 5 (merge of develop and kit re-cut)
- Merged `origin/develop` (language-policy rows regenerated). Kit re-cut with `build --full --reread-sections` on a fresh clean install: errors 10 -> 10 (136 in between, then fixed), lists 0 -> 41, `notListed` 426 -> 253, `kit-sections-check` 0. 124 repeater slots no component prints are `nonVisual` in `seed/slot-limits.json`; the About band now prints the page's own title (one title slot, contract revision 37, render-map row updated). The release, pack and ten receipts below are of the PREVIOUS state (pack-10) and are stale: pack hash and contract revision changed. Fast Gate fg-43 passes and all 63 tiles are byte-identical to fg-42.

## Where it stands (before session 5)
- **Template, P0-P7 done on the final state.** Fast Gate `qa/fg-42` passed (0 notes, contract revision 36); four stage runs on the QA site (`qa/y-*`) read by lens readers (Sonnet 5.5; layout also by Opus 5.5), no note raised; forms + mail, admin round trip and recovery pass (`p7c10/`); an independent verifier built pack-10 on its own port (`indep5/report.md`, four minor doc gaps: positional arguments of `forms-check.mjs`, flags of `recovery-check.mjs` and its self-restart, masthead id pick).
- **Release chain passed on pack-10** (`chain-10/`: qa with ten receipts in `reviews-10/`, content-api, release). The release folder is `chain-10/release.2`, cut with `--tag tracy-morgan/emdash-0.x` from a fresh clean install (`chain17-site`); it carries `design-system-roles.json` (unresolved 0) and `tracy_setting.json` (`languages: ["en"]`).
- **Kit** unchanged: `contracts/0.1.0/template-kit.json` (77 blocks, 10 errors, all EmDash-inherent), `kit-sections-check` 0 on 30 pages, looks current (0 shots need a look). A rebuild with the same options gave the same gap list; the repo copy was kept. No approval: the owner approves.
- **Content coverage** measured last on a clean install of the released zip (`chain18-site`): 0 unaccepted holes, 6 accepted with reasons (D27).
- **Design system:** `design-system-measurement.json` re-measured on that install (flow 64/64, preview light and dark, 8 pages each); readiness 46 PASS, 0 FAIL.
- **`road-precheck.mjs --stage release` on `chain-10/release.2`: CLEAR (0 blockers, 0 worth-fixing, 0 pending).**
- Repo rows: `quickstart-render-map.json` (revision 36), `template-profiles.json` (`tracy-morgan/emdash-0.x`), DS slot contract and palette.

## Known differences left on purpose (DECISIONS D20–D28)
End-of-article order (Next above the tags); article title band about 130 px taller than the source at 768; four sidebar tags where the source shows a fifth no post carries; blog pager five pages for 25 posts; home accordion toggles and the client-logo band are larger than the source's; the 404 sub-line wording. Two minor doc gaps of the last verifier (no command to pick the masthead id from the JSON list; the SMTP example omits the default host and port).

## Method notes
- Receipts name the coding agent as reviewer: no person has signed anything; the kit has no approval.
- `release.mjs` needs the `sqlite3` CLI: a Node shim (`shim/sqlite3`) outside the repo was used.
- Lens notes were written by the readers; when a reader wrote files with a script it was asked to retype them.
- The `language-policy` PR check reads the policy from the base branch: the Morgan rows must reach `develop` first.

## Evidence (outside the repository)
`qa/fg-42`, `qa/y-*`, `chain-10/` (receipts `reviews-10/`, release `release.2`), `pack-10/`, `p7c10/`, `evid-10/`, `indep5/`, `ds-10/`, `kit4/` (kit work folder with `icon-classes.json`), `classes/` (class and looks work), `cov-final2*`, `setting/tracy_setting.json`, `scripts/` (reader briefs, shot and langpolicy helpers), `shim/sqlite3`.
