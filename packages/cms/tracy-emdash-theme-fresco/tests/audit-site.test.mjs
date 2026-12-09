// tools/audit-site.mjs: the routing audit starts from every published route and refuses to call the crawl complete otherwise.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { publishedRoutes, unreached } from '../tools/audit-site.mjs'

const model = JSON.parse(readFileSync(new URL('../seed/site-model.json', import.meta.url), 'utf8'))
const config = JSON.parse(readFileSync(new URL('../template.config.json', import.meta.url), 'utf8'))

test('publishedRoutes: the home page, every model route, the blog posts and the Search page', () => {
  const routes = publishedRoutes(model, config)
  assert.equal(routes[0], '/')
  for (const p of ['/about', '/menu', '/blog', '/search']) assert.ok(routes.includes(p), p)
  assert.ok(routes.filter((p) => p.startsWith('/blog/')).length >= 10, 'the posts')
  assert.equal(new Set(routes).size, routes.length, 'no duplicate')
})

test('unreached: a route the crawl did not reach with 200 is named, an audited one is not', () => {
  const audit = {
    pages: [
      { path: '/', status: 200 },
      { path: '/blog', status: 200 },
      { path: '/menu', status: 404 }
    ]
  }
  assert.deepEqual(unreached(audit, ['/', '/blog', '/menu', '/search']), ['/menu', '/search'])
  assert.deepEqual(unreached({ pages: [] }, ['/']), ['/'])
})
