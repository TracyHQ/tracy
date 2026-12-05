# Acceptance, packaging and recovery

Read ../AGENTS.md. Regenerate inventory after source changes with
`node tools/generate-docs.mjs`. When validation is authorized, run
`node tools/generate-docs.mjs --check`; it checks completeness/freshness, not prose
accuracy or runtime behavior. Regenerate artifact.json after documentation updates.

## Commands

| Check | Command |
| --- | --- |
| Kit regression tests (mock EmDash, no live site) | `node --test tests/*.test.mjs`. `tests/audit.test.mjs` starts a browser: have a Chromium (`pnpm exec playwright install chromium`) or set `RENDER_CHROME_PATH=<executable>` first (`docs/install.md`). Run it from the site directory built from the closed package (`tools/clean-install.sh`, see the receiver's sequence below), where `RENDER_CHROME_PATH` is set. **Exact result in a closed package of 1.4.19: it exits 0 with 568 tests, 559 passed, 0 failed, 9 skipped** (about 4 minutes). Each skip prints its reason; they are checks that are build repository only: their inputs a closed package does not hold: the four tests of `tests/contract-owner-decisions.test.mjs` and the release-pack patch test of `tests/picomatch-extglob-redos.test.mjs` (no `qa.contract.json`), `tests/page-gate.test.mjs` "page-records.ts is the same file in every EmDash theme" (no sibling theme folders), the IBM notice comparison of `tests/fonts-local.test.mjs` (no `apps/tracy-web`) and the two role-scan tests of `tests/release-role-scan.test.mjs` (no `packages/design`). Any other skip, and any failure, is a real finding. |
| Source model gate | `node contract/validate.mjs seed/site-model.json` |
| Seed validity | `node tools/validate-seed.mjs seed/seed.json` |
| Seed rebuild from the model | `node tools/compile-seed.mjs seed/site-model.json seed --config seed/compile.config.json && node ingest/finish-seed.mjs --seed seed --model seed/site-model.json --images <quickstart>/images` |
| Import state of a running site | `node tools/seed-apply.mjs status --site <origin>` |
| Routing/SEO audit | `node tools/audit.mjs <origin> <new-dir> --config template.config.json` (`<new-dir>` is a folder that does not exist yet, under `evidence/` by convention, e.g. `evidence/audit-1`; the tool creates it; takes about 8 minutes for the 522 pages of the demo; needs a Chromium, see `docs/install.md`; the page limit is `audit.maxPages` of `template.config.json` (1000), which `--max <n>` overrides: an incomplete crawl fails) |
| Acceptance matrix (build repository only: `qa.contract.json` and the design source are not in the closed package) | `node tools/qa.mjs --contract qa.contract.json --source <source-copy> --site <origin> --out <new-dir> --browser` |
| Fast Gate, then visual review (build repository only) | `node tools/fast-gate.mjs plan --contract qa.contract.json` → `node tools/visual-qa.mjs … --scope fast-gate` → `fast-gate.mjs verdict` → `--scope full` |
| Editability | with `RENDER_CHROME_PATH=<executable>` set for both browser tools (`docs/install.md`): `node tools/admin-session.mjs --site <origin> --email tracy-agent@tracy.ai --out admin-state.json`, then `node tools/admin-roundtrip.mjs --site <origin> --storage-state admin-state.json --entry /_emdash/admin/content/hero/<entry id> --field field-sub --public / --out roundtrip.json`. Needs SMTP and a Mailpit (`docs/install.md`). Either account signs in (`tracy-agent@tracy.ai` always exists; the owner only when `TRACY_OWNER_EMAIL` was set before bootstrap): use `tracy-agent@tracy.ai` for a script, the owner for a person. `<entry id>` is `data.item.id` of the JSON (`{success, data: {item, _rev}}`) that `curl -H "Authorization: Bearer $(cat data/tracy-agent.token)" -H 'X-EmDash-Request: 1' <origin>/_emdash/api/content/hero/home-hero` (agent token, from the site directory); `--field` is the editor input's DOM id, `field-<field name>`, not the bare field name. |
| Forms | `node tools/forms-check.mjs <origin> <admin-state.json> <out-report.json>`, e.g. `evidence/forms-check.json` (the third argument is the **output** report; never pass `tools/forms.json`, which is the form definition the bootstrap reads): the footer newsletter blocked when invalid, posted once on a double click, confirmed, listed under admin → Submissions (no notification mail: the form names no recipient) |
| Recovery | `node tools/recovery-check.mjs --site <origin> --token-file data/tracy-agent.token --collection hero --slug home-hero --field title --public / --out recovery.json --port <port>` from the site directory (it stops and restarts the server) |
| Receiving a closed package | `node tools/distribution.mjs verify .` in the package root: every file against `distribution.json`. It proves the package is consistent, not that it is the one released: compare the `artifactHash` it prints with the one in `VERIFICATION.json` and `manifest.json`, which are release assets next to the closed package (the release folder the package came in), not files inside it. A receiver who was handed the package alone (an independent handover) cannot do that comparison: ask the sender for the `artifactHash` out of band (the release README or the release page) and compare it by eye, otherwise the check proves consistency only. The `contractHash` it also prints is the hash of the contract the package was packed against; `artifact.json` and `qa.contract.json` are build repository only records and are not shipped, so there is nothing in the package to compare it with: it is meaningful only next to the release's `VERIFICATION.json`. |
| Package (build repository only) | `node tools/distribution.mjs pack qa.contract.json <new-dir>` then `verify <dir>` |
| Clean install from the package | `cd <package-dir> && tools/clean-install.sh <empty-dir> <port>`. Pass check, by hand: `/`, one static page (`/pricing`) and one post detail page answer 200 (`curl -s -o /dev/null -w '%{http_code}' <origin>/product/blog` is the list; a post is `<origin>/product/blog/<slug>`, and the slugs come from `curl -H "Authorization: Bearer $(cat data/tracy-agent.token)" -H 'X-EmDash-Request: 1' '<origin>/_emdash/api/content/posts?limit=2'`, from the site directory), `/404` answers 404, `/_emdash/admin` redirects to the login, and `seed-apply status` shows every entry `same`. The server it starts runs under `nohup` with no pid file: find it with `lsof -ti tcp:<port>` and stop it with `kill <pid>` after checking `/proc/<pid>/cwd` is the site folder. |

A receiver's sequence, in this order, with `RENDER_CHROME_PATH` set and a Mailpit running. Steps 1 and 2 run from the **package root**; every later step, and the kit tests, run from the **site directory** (`<empty-dir>` of step 2): the package itself has no `node_modules` (browser tools fail there with ERR_MODULE_NOT_FOUND), and `clean-install.sh` copies `tools/`, `tests/` and the config into the site, where the dependencies are installed:

1. `node tools/distribution.mjs verify .`
2. `tools/clean-install.sh <empty-dir> <port>` and the pass check of the row above (set `TRACY_OWNER_EMAIL` first if an owner account is wanted)
3. from the site directory: `cd <empty-dir>`, then `node tools/configure-smtp.mjs --site <origin> --host 127.0.0.1 --port 1025 --from <address> --test <address>` (`docs/install.md`, Forms and mail)
4. from the site directory: `node tools/admin-session.mjs …` then `node tools/admin-roundtrip.mjs …` (the Editability row); optionally the Forms row
5. from the site directory: `node tools/audit.mjs …` (the audit row)
6. from the site directory: the kit tests (first row)

`evidence/` is a folder of the **site directory** (never of the package, which must stay unchanged: `verify .` passes again afterwards); every run writes into a new directory under it (gitignored); receipts for review gates are
written with `tools/qa-receipt.mjs` next to the evidence they cite.

An editability round trip leaves a mark: the entry it edited and restored is counted as editor-owned afterwards
(`seed-apply status` reports `editor 1`, because its revision changed), and a later seed update skips it unless forced. Run
the round trip on a throw-away site, or on an entry you are content to keep as it is.

## Backup and restore

- `tools/backup.sh [data] [uploads] [out]` — SQLite online backup, uploads, seed receipts and token into
  `<template-id>-<stamp>.tgz`.
- `tools/restore.sh <tgz> [data] [uploads]` — stop the site first. It reads the whole archive and opens
  the database before moving the current state aside as `*.before-restore-<stamp>`; nothing is deleted.
- Keep `EMDASH_ENCRYPTION_KEY` with the backups: restored plugin secrets (SMTP credentials) are unreadable
  without the key that encrypted them.

## Export rules

Export source through `distribution.include` of `qa.contract.json`; never customer databases, uploads,
secrets, tokens, backups or `*.before-restore-*` directories. `AGENTS.md` and `docs/` ship with the source,
outside public routes.

## Known blockers

- Licence: settled. JoomlArt released the design, content and images under GPL-2.0-or-later on 26/10/2026
  (`LICENSE`, `PROVENANCE.md`, content-rules.md).
- Acceptance gates are recorded per run in the evidence directory; a gate without evidence is pending,
  never passed.
