#!/usr/bin/env node
// Measures the SOURCE (the live Joomla site of the stand) for ingest/build-contract.mjs: the computed style of every role of
// ingest/contract-spec.json on every page and variant, and the strings the contract expects. Needs the source running.
//   node ingest/measure-source.mjs <source-origin> [--out ingest/source-measures.json]
import { readFileSync, writeFileSync } from 'node:fs'
import { launchBrowser } from '../tools/qa-browser.mjs'
import { revealAos } from '../tools/qa-browser.mjs'

const origin = (process.argv[2] ?? '').replace(/\/$/, '')
if (!origin) {
  console.error('usage: measure-source.mjs <source-origin> [--out file]')
  process.exit(2)
}
const out = process.argv.includes('--out')
  ? process.argv[process.argv.indexOf('--out') + 1]
  : 'ingest/source-measures.json'
const spec = JSON.parse(readFileSync(new URL('./contract-spec.json', import.meta.url), 'utf8'))
const roleById = Object.fromEntries(spec.roles.map((r) => [r[0], r]))
const base = spec.base
const SIZE = {
  1440: { width: 1440, height: 900 },
  768: { width: 768, height: 1024 },
  390: { width: 390, height: 844 }
}
const browser = await launchBrowser()
const result = { pages: {}, content: {} }
for (const pg of spec.pages) {
  result.pages[pg.id] = {}
  result.content[pg.id] = {}
  const roles = pg.bare ? pg.roles : [...base, ...pg.roles]
  for (const v of spec.variants) {
    const [w, theme] = v.split('-')
    const ctx = await browser.newContext({ viewport: SIZE[w] })
    const page = await ctx.newPage()
    const url = `${origin}${pg.src === '/' ? '/' : pg.src}${theme === 'dark' ? '?theme=dark' : '?theme=light'}`
    await page.goto(url, { waitUntil: 'load' })
    await page.waitForTimeout(800)
    await revealAos(page)
    await page.evaluate(() => document.fonts.ready)
    result.pages[pg.id][v] = {}
    for (const id of roles) {
      const [, , src, props] = roleById[id]
      const styles = await page.evaluate(
        ({ src, props }) => {
          const els = [...document.querySelectorAll(src)].filter((e) => {
            const r = e.getBoundingClientRect()
            return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'
          })
          if (!els.length) return null
          const c = getComputedStyle(els[0])
          return Object.fromEntries(props.map((p) => [p, c.getPropertyValue(p)]))
        },
        { src, props }
      )
      if (styles) result.pages[pg.id][v][id] = { styles }
    }
    if (v === spec.variants[0]) {
      for (const [id, , src] of pg.content) {
        result.content[pg.id][id] = await page.evaluate((s) => {
          const e = document.querySelector(s)
          return e ? (e.innerText || e.textContent || '').replace(/\s+/g, ' ').trim() : null
        }, src)
      }
      result.content[pg.id].h1 = await page.evaluate(() =>
        (document.querySelector('h1')?.innerText ?? '').replace(/\s+/g, ' ').trim()
      )
      result.content[pg.id].title = await page.title()
    }
    await ctx.close()
  }
  console.log(`measured ${pg.id}`)
}
await browser.close()
writeFileSync(out, JSON.stringify(result, null, 1) + '\n')
console.log(`wrote ${out}`)
