# Content and owner decisions

Read ../AGENTS.md. Decisions of this port are in `DECISIONS.md` (repository checkout); the ones an installer needs:

- Seed changes are separate from edits to an installed customer's site; `tools/personalize.mjs` (map: `seed/personalize.json`) is the only tool that rewrites demo words for a customer.
- Missing material stays missing: no alt text, prices, openings, addresses or testimonials are invented. Distribution price is distinct from license terms. Preserve upstream notices.
- The Joomla system pages of the source (login, registration, profile, typography, offline, smart search, tagged items) are not ported (DECISIONS D8); the footer keeps its four columns and links only pages this template has (L1).

## Personalization map (`seed/personalize.json`)

Which rule owns which demo words (LANG-2: every word a component prints reaches one of them; `tests/personalize-coverage.test.mjs` derives the printed collections and chrome words from `src/**` and fails when one is uncovered):

- **identity** (the customer's own answers, written exactly): the brand name, the copyright line (`{year}` and `{name}`), the Company block's address, phone and e-mail, the header phone, the contact page's address, phone and e-mail, the home page title and the social row. An unanswered contact value keeps the demo's, named under `unanswered`.
- **replace** (demo brand to the customer's name, everywhere): "JA Vega", "ja_vega" and "Vega" (whole word).
- **copy** and **blocks** (written by the model for the sector): the section headings and lines, the feature, service and value cards, the reviews and job titles, the team headings, the call to action, the partner lines, the contact intro and the line under each page title.
- **rewrite**: all 56 demo posts (9 news articles, 47 projects) and the six service pages: title, body and tags (the topic words, one per line).
- **facts** (removed, never invented): the counters and figures, the subscriber count, the avatar-row count, the partner logos, and the founding year, client and project counts of the About band.
- **labels** (interface words, translated and never rewritten): the whole `chrome` entry (every word the template prints, accessible names included) and `contact` entry, page titles, the button and heading words of the sections.
- **forms**: the contact form of `tools/forms.json` (`contact-en`): labels and placeholders from the rule, the notification address from the `email` answer (`notifyEmails`).
- **terms**: the categories.

`keptText` holds one entry, `chrome/chrome.not_found_text`: the neutral "request failed" message of the error page, which says nothing about a company and is translated by `labels`. Known and left: the Forms plugin's own words are translated by `FormWords.astro`, not by the map; a post's cover and body pictures stay the demo's until the customer replaces them; the subscribe box is drawn disabled until a mailing-list form is bound to it.
