# Installation

Read ../AGENTS.md. Localhost setup and production requirements are separated below.
Real customer authentication must not depend on a development bypass. Runtime credentials
and encryption keys are private installation state, never source assets.

## Requirements

Node >= 22.23.4 (24.11.1 is what the template was built with) and pnpm 11 (`packageManager` in
`package.json`). The package is a standalone pnpm project: its own `pnpm-workspace.yaml` marker and
lockfile. `better-sqlite3`, `esbuild` and `sharp` compile native parts during install.

Also on the machine: `curl` (bootstrap), `rsync` and `lsof` (`tools/clean-install.sh`), and network access during `pnpm
install` (the packages; the web fonts ship inside the package in `src/fonts/`, the build downloads none). A full install from an empty folder takes about 30 seconds.
For the browser tools (`admin-session`, `admin-roundtrip`, `forms-check`, `audit`, `qa`) Playwright needs a Chromium:
`pnpm exec playwright install chromium`, or point `RENDER_CHROME_PATH=<executable>` (or `RENDER_CHROME_CHANNEL=chrome`) at one. The same variable is needed by `node --test tests/*.test.mjs` (`tests/audit.test.mjs` starts a browser).

## Empty destination, localhost

```bash
# from a copy of this package in an empty directory
pnpm install --frozen-lockfile
pnpm build
HOST=127.0.0.1 PORT=4361 EMDASH_SITE_URL=http://127.0.0.1:4361 node dist/server/entry.mjs &   # SSR server; SITE_DATA_DIR defaults to ./data
tools/bootstrap-site.sh http://127.0.0.1:4361 ./data         # explicit origin + data dir
node tools/seed-apply.mjs status --site http://127.0.0.1:4361
```

`EMDASH_SITE_URL` is required on a built site: EmDash 1.x refuses production setup without it (`SITE_URL_REQUIRED`).
`tools/clean-install.sh <empty-dir> <port>` performs the same steps into a new directory with preflight
checks (refuses non-empty, symlinked or nested destinations and busy ports) and sets it itself. It passes
`TRACY_OWNER_EMAIL` and `TRACY_OWNER_NAME` through from its environment.

Bootstrap does, idempotently: first-run setup with the seed's content → `tools/mint-admin.cjs` (an
admin for the resident agent (`tracy-agent@tracy.ai`, `TRACY_AGENT_EMAIL` in that script) plus a Personal Access Token in `data/tracy-agent.token`, mode 0600) →
`seed-apply schema`, `content`, `media` (uploads `seed/media/` per `seed/media-map.json`), `forms`
(creates the forms in `tools/forms.json` and writes their ids per `template.config.json`) → `status`.
Exit 3 means some entries need a human decision; it never forces.

Development: `pnpm exec astro dev --port <port> --host 127.0.0.1` runs a daemon
(`pnpm exec astro dev status|logs|stop`).

## Environment

Copy `.env.example` to `.env` for a deployed site:

| Variable | Purpose |
| --- | --- |
| `EMDASH_ENCRYPTION_KEY` | Encrypts plugin secrets at rest (`npx emdash secrets generate`). Losing it loses those secrets. |
| `EMDASH_SITE_URL` | Public origin for absolute URLs (canonical, media, Open Graph) behind a proxy |
| `SITE_DATA_DIR` | Directory of `data.db` (default `./data`); `uploads/` stays beside the app |
| `HOST`, `PORT` | Bind of `node dist/server/entry.mjs` |
| `TRACY_OWNER_EMAIL`, `TRACY_OWNER_NAME` | Optional: bootstrap also seeds the owner as an admin. Set them **before** `tools/clean-install.sh` or `tools/bootstrap-site.sh` runs: the owner is created by bootstrap, not later. |

## Owner authentication

The admin is `/_emdash/admin`. The accounts a fresh install has are the resident agent, `tracy-agent@tracy.ai`
(always), and the owner, only when `TRACY_OWNER_EMAIL` was set before bootstrap. Either signs in with a passkey or an
**email link** on the built site; the link is sent by mail, so SMTP must be configured first (next section). The agent
token is for API/MCP automation only. For a script, `tools/admin-session.mjs --site <origin> --email tracy-agent@tracy.ai
--out admin-state.json` reads the link from a local Mailpit (`http://127.0.0.1:8025`) and saves the browser state. Several sites may share one Mailpit: the tool accepts only a sign-in link whose origin is the `--site` it was given and ignores the links mails for other sites carry. The development bypass
(`/_emdash/api/setup/dev-bypass`) exists only under `astro dev` and must never be used as production auth.

## Forms and mail

Two forms are created by bootstrap (`tools/forms.json`, bound in `template.config.json`): the footer newsletter
(`newsletter-en`) and the contact form (`contact-en`, in the `helix-support` entry of `contact_block`). Mail delivery, and
the admin email link, need SMTP: `node tools/configure-smtp.mjs --site <origin> --from <sender address> --test <address>`
configures the Generic SMTP provider of `emdash-smtp` (Mailpit locally: `--host 127.0.0.1 --port 1025`; `--from` is
required because `mail.fromEmail` ships empty). Without SMTP, submissions are stored and visible in the admin but no
mail is sent, and nobody can sign in by email link.

## Identifying a site before changing it

Record origin, port, `SITE_DATA_DIR` and the process id (`astro dev status`, or the `node
dist/server/entry.mjs` process and its working directory) before any write; several sites can run on one
machine and each has its own `data/`.
