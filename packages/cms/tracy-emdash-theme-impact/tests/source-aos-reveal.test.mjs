// The source capture must show what a scroll-reveal library (AOS) holds invisible: a full-page screenshot does not scroll, and
// AOS hides an element again when it leaves the screen, so the shot of a JA Vega page had blank bands (2026-11-25). The page below
// removes `aos-animate` as soon as an element is off screen, like AOS with `once: false`.
import assert from 'node:assert/strict'
import http from 'node:http'
import { describe, it } from 'node:test'
import { launchBrowser, revealAos } from '../tools/qa-browser.mjs'

const PAGE = `<!doctype html><html lang="en"><head><style>
[data-aos]{opacity:0;transform:translateY(40px);transition:opacity .4s}
[data-aos].aos-animate{opacity:1;transform:none}</style></head><body style="margin:0">
<div style="height:3000px"></div><h2 id="late" data-aos="fade-up">Late title</h2><div style="height:1500px"></div>
<script>
  const io = new IntersectionObserver((es) => es.forEach((e) => e.target.classList.toggle('aos-animate', e.isIntersecting)))
  document.querySelectorAll('[data-aos]').forEach((el) => io.observe(el))
</script></body></html>`

const serve = () =>
  new Promise((res) => {
    const srv = http.createServer((_q, r) => {
      r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
      r.end(PAGE)
    })
    srv.listen(0, '127.0.0.1', () =>
      res({ origin: `http://127.0.0.1:${srv.address().port}`, close: () => new Promise((r) => srv.close(r)) })
    )
  })
const opacity = (p) => p.evaluate(() => getComputedStyle(document.getElementById('late')).opacity)

describe('source capture reveals scroll-reveal elements', () => {
  it('without the reveal the element below the fold is invisible; with it the title is shown (negative: the old capture)', async () => {
    const site = await serve()
    const browser = await launchBrowser()
    try {
      const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
      await page.goto(site.origin)
      await page.waitForTimeout(300)
      assert.equal(await opacity(page), '0', 'the old capture sees a blank band')
      await revealAos(page)
      assert.equal(await opacity(page), '1')
    } finally {
      await browser.close()
      await site.close()
    }
  })
})
