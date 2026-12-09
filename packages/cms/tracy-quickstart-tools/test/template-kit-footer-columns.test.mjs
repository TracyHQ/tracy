// A footer built as one block of several columns: each column takes its own heading, and a list of glyph links with no
// heading of its own does not take the first column's (SaaS 1.4.20: "PRODUCT" with two empty-label links).
import assert from 'node:assert/strict'
import { test } from 'node:test'

import { chromium } from '@playwright/test'

import { readPage } from '../template-kit/lib/site/read-page.js'

const HTML = `<body><main><p>Page</p></main>
<footer data-kit-block="footer"><div class="brand"><p>Tagline</p>
  <ul class="social"><li><a href="https://github.com/x"><svg></svg></a></li><li><a href="https://x.com/x"><svg></svg></a></li></ul></div>
  <div class="col"><h3>Product</h3><ul><li><a href="/a">Features</a></li><li><a href="/b">Pricing</a></li><li><a href="/c">Docs</a></li></ul></div>
  <div class="col"><h3>Developers</h3><ul><li><a href="/d">API</a></li><li><a href="/e">Status</a></li></ul></div>
  <nav class="col"><h3>Company</h3><ul><li><a href="/f">About</a></li><li><a href="/g">Contact</a></li></ul></nav>
</footer></body>`

test('footer columns: every column has its own heading and a heading-less glyph list has none', async (t) => {
  let browser
  try {
    browser = await chromium.launch()
  } catch {
    return t.skip('no Chromium available')
  }
  try {
    const page = await browser.newPage()
    await page.setContent(HTML)
    const read = await page.evaluate(readPage, { siteName: null, contactPattern: 'zzz' })
    const groups = read.navGroups.map((g) => [g.heading, g.links.length])
    assert.deepEqual(groups, [
      [null, 2],
      ['Product', 3],
      ['Developers', 2],
      ['Company', 2]
    ])
  } finally {
    await browser.close()
  }
})
