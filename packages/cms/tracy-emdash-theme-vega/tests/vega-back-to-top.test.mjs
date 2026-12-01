// The back-to-top tab of WordPress 1.1.16 (`parts/footer.html` prints `<a href="#top" class="jv-back-to-top" aria-label="Back to top">`) is in the port:
// the footer prints it with the `back_to_top_label` field, the field is in the schema, the seed and the field map, the script shows it once the header
// is out of view, and the style hides it until then (DECISIONS L14).
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const read = (f) => readFileSync(path.join(ROOT, f), 'utf8')

describe('back to top', () => {
  it('the footer prints the link with the label of the site entry', () => {
    const f = read('src/components/site/Footer.astro')
    assert.match(
      f,
      /<a href="#top" class="vg-back-to-top" data-vg-top aria-label=\{site\.back_to_top_label\}/
    )
  })
  it('the field exists in the schema, the seed and the field map, with its English text', () => {
    const model = JSON.parse(read('seed/site-model.json'))
    assert.ok(
      JSON.stringify(model).includes('"name": "back_to_top_label"') ||
        JSON.stringify(model).includes('"name":"back_to_top_label"')
    )
    const seed = read('seed/seed.json')
    assert.match(seed, /"slug": "back_to_top_label"/)
    assert.match(seed, /"back_to_top_label": "Back to top"/)
    assert.match(read('seed/field-map.json'), /"chrome\.back_to_top_label"/)
    assert.match(read('ingest/words/chrome.json'), /"back_to_top_label": "Back to top"/)
  })
  it('the script toggles it by the scroll position and scrolls to the top', () => {
    const s = read('src/lib/carousel-client.ts')
    assert.match(s, /\[data-vg-top\]/)
    assert.match(s, /classList\.toggle\('is-shown'/)
    assert.match(s, /window\.scrollTo\(\{ top: 0/)
  })
  it('the style hides it until the header is out of view', () => {
    const c = read('src/styles/pages.css')
    assert.match(c, /\.vg-back-to-top \{[^}]*opacity: 0/)
    assert.match(c, /\.vg-back-to-top\.is-shown \{ opacity: 1/)
  })
})
