/**
 * A Find row's "Build your site" that the build door refuses (dev 02/12/2026): the card is made, the build is refused
 * (`RESEARCH_NOT_DONE`, a daily limit, …), and the press must say so beside the row's results, naming why and what to
 * do, never end in silence.
 *
 *   node --test packages/site/tracy-website-opportunities/test/client-find-build-refused.test.mjs
 */
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { after, before, test } from 'node:test'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const repo = path.resolve(here, '..', '..', '..', '..')
const store = path.join(repo, 'node_modules', '.pnpm')
const require = createRequire(import.meta.url)

function fromStore(prefix, name) {
  const hit = existsSync(store) ? readdirSync(store).find((d) => d.startsWith(prefix)) : undefined
  const dir = hit && path.join(store, hit, 'node_modules', name)
  if (!dir || !existsSync(dir)) throw new Error(`${prefix}* is not in ${store}; run pnpm install`)
  return dir
}

const REACT = fromStore('react@18.3.1', 'react')
const REACT_DOM = fromStore('react-dom@18.2.0_react@18.3.1', 'react-dom')

let outDir = ''
/** @type {any} */
let lib
/** @type {any} */
let dom
const located = []

let pendingScheduler
before(async () => {
  // React's unreferenced MessageChannel still needs a live event loop while act settles.
  pendingScheduler = setInterval(() => {}, 1000)
  const { JSDOM } = createRequire(path.join(fromStore('jsdom@', 'jsdom'), 'package.json'))('jsdom')
  dom = new JSDOM('<!doctype html><html><body></body></html>', {
    pretendToBeVisual: true,
    url: 'https://cowork.tracy.test/new/'
  })
  const { window } = dom
  for (const name of [
    'window',
    'document',
    'navigator',
    'localStorage',
    'Node',
    'Element',
    'HTMLElement',
    'HTMLInputElement',
    'HTMLSelectElement',
    'KeyboardEvent',
    'MouseEvent',
    'CustomEvent',
    'FocusEvent',
    'Event',
    'getComputedStyle',
    'requestAnimationFrame',
    'cancelAnimationFrame'
  ]) {
    Object.defineProperty(globalThis, name, {
      value: name === 'window' ? window : window[name],
      configurable: true,
      writable: true
    })
  }
  // A visitor who already allowed location: public mode must still not ask for it on its own.
  Object.defineProperty(window.navigator, 'geolocation', {
    value: {
      getCurrentPosition: (ok) => {
        located.push('asked')
        ok({ coords: { latitude: 1, longitude: 2, accuracy: 10 } })
      }
    },
    configurable: true
  })
  Object.defineProperty(window.navigator, 'permissions', {
    value: { query: async () => ({ state: 'granted' }) },
    configurable: true
  })
  window.isSecureContext = true
  class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  for (const target of [globalThis, window]) target.ResizeObserver ??= ResizeObserver
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  const Channel = globalThis.MessageChannel
  globalThis.MessageChannel = class extends Channel {
    constructor() {
      super()
      queueMicrotask(() => this.port1.unref())
    }
  }
  outDir = mkdtempSync(path.join(process.env.TRACY_TEST_ARTIFACT_DIR || tmpdir(), 'wo-find-refused-'))
  const outfile = path.join(outDir, 'find-build.cjs')
  await require('esbuild').build({
    stdin: {
      contents: `
        export { createRoot } from 'react-dom/client'
        export { createElement, act, useReducer, useMemo } from 'react'
        export { FindView } from './find.tsx'
        export { flowReducer, initialFlow } from './flow.ts'
        export { createRequestIds } from './request-ids.ts'
        export { en } from './strings.ts'
      `,
      resolveDir: path.join(here, '..', 'src', 'client'),
      loader: 'tsx'
    },
    bundle: true,
    platform: 'node',
    format: 'cjs',
    jsx: 'automatic',
    alias: { react: REACT, 'react-dom': REACT_DOM },
    loader: { '.css': 'empty' },
    define: { 'process.env.NODE_ENV': '"development"' },
    outfile,
    logLevel: 'error'
  })
  lib = require(outfile)
})

after(() => {
  clearInterval(pendingScheduler)
  if (outDir) rmSync(outDir, { recursive: true, force: true })
  dom?.window.close()
})

const frames = (n = 6) => lib.act(() => new Promise((r) => setTimeout(r, n * 20)))
const t = (key, params) =>
  String(lib.en[key] ?? key).replace(/\{(\w+)\}/g, (m, k) => (params && k in params ? String(params[k]) : m))
const FIND = '/new/?tab=tracy:website-opportunities&wo-view=find&wo-at=12.24,109.19&wo-radius=3000'

function api(refusal) {
  const calls = []
  const proxy = new Proxy(
    {},
    {
      get:
        (_, name) =>
        async (...args) => {
          calls.push([String(name), ...args])
          if (name === 'capabilities') return { ok: true, status: 200, body: {} }
          if (name === 'search')
            return {
              ok: true,
              status: 200,
              body: {
                provider: 'google-places',
                center: { lat: 12.24, lon: 109.19 },
                candidates: [
                  {
                    provider: 'google-places',
                    providerId: 'ChIJ-camen',
                    name: 'Ca-men',
                    kind: 'restaurants',
                    lat: 12.24,
                    lon: 109.19,
                    status: 'researched',
                    research: { researchedAt: '2026-11-30T10:05:00.000Z', canBuild: true },
                    findAction: { kind: 'build' }
                  }
                ]
              }
            }
          if (name === 'create') return { ok: true, status: 201, body: { opportunity: { id: 'opp-new' } } }
          if (name === 'buildDemo') return refusal
          return { ok: false, status: 404, code: 'UNSUPPORTED' }
        }
    }
  )
  return { api: proxy, calls }
}

async function mount(fake) {
  window.history.replaceState(null, '', FIND)
  const host = document.createElement('div')
  document.body.append(host)
  const root = lib.createRoot(host)
  const opened = []
  function Harness() {
    const [flow, dispatch] = lib.useReducer(lib.flowReducer, undefined, () => ({
      ...lib.initialFlow(),
      view: { name: 'find' }
    }))
    const ids = lib.useMemo(() => lib.createRequestIds(() => crypto.randomUUID()), [])
    const watched = (event) => {
      if (event.type === 'open') opened.push(event.view)
      dispatch(event)
    }
    return lib.createElement(lib.FindView, { t, api: fake, ids, flow, dispatch: watched, onSent() {} })
  }
  await lib.act(async () => root.render(lib.createElement(Harness)))
  await frames(15)
  return { host, root, opened }
}

function pickTemplate(event) {
  event.preventDefault()
  event.detail.resolve({ cms: 'emdash', quickstart: 'ja-diner/emdash', design: 'ja-diner' })
}

async function pressBuild(host) {
  const button = [...host.querySelectorAll('button')].find((b) => b.textContent === t('v3.buildDemo'))
  assert.ok(button, 'the row offers Build your site')
  await lib.act(async () => button.dispatchEvent(new MouseEvent('click', { bubbles: true })))
  await frames(10)
}

const alerts = (host) => [...host.querySelectorAll('[role="alert"]')].map((n) => n.textContent)

test('RESEARCH_NOT_DONE after the card was made: the press says the research is not finished and opens the business', async () => {
  window.addEventListener('tracy:pick-template', pickTemplate)
  try {
    const { api: fake, calls } = api({
      ok: false,
      status: 409,
      code: 'RESEARCH_NOT_DONE'
    })
    const { host, root, opened } = await mount(fake)
    await pressBuild(host)
    assert.equal(calls.filter((c) => c[0] === 'create').length, 1)
    assert.equal(calls.filter((c) => c[0] === 'buildDemo').length, 1)
    const said = alerts(host)
    assert.equal(said.length, 1, `one message: ${JSON.stringify(said)}`)
    assert.ok(said[0].includes('Ca-men'), said[0])
    assert.ok(said[0].includes(t('reason.research_not_done')), said[0])
    const go = [...host.querySelectorAll('button')].find((b) => b.textContent === t('build.openPlace'))
    assert.ok(go, 'a way to the new card, where its research starts')
    await lib.act(async () => go.dispatchEvent(new MouseEvent('click', { bubbles: true })))
    assert.deepEqual(opened, [{ name: 'detail', id: 'opp-new' }])
    await lib.act(async () => root.unmount())
  } finally {
    window.removeEventListener('tracy:pick-template', pickTemplate)
  }
})

test('any other refusal of the build is shown with its reason, not swallowed', async () => {
  window.addEventListener('tracy:pick-template', pickTemplate)
  try {
    const { api: fake } = api({ ok: false, status: 429, code: 'DEMO_BUILD_DAILY_LIMIT' })
    const { host, root, opened } = await mount(fake)
    await pressBuild(host)
    const said = alerts(host)
    assert.equal(said.length, 1, JSON.stringify(said))
    assert.ok(said[0].includes('Ca-men'), said[0])
    assert.ok(said[0].includes(t('reason.demo_build_daily_limit')), said[0])
    assert.ok(!said[0].includes('reason.'), said[0])
    assert.ok([...host.querySelectorAll('button')].some((b) => b.textContent === t('build.openPlace')))
    assert.deepEqual(opened, [])
    await lib.act(async () => root.unmount())
  } finally {
    window.removeEventListener('tracy:pick-template', pickTemplate)
  }
})

test('BUILD_EXISTS (another build started after the row loaded) names that site and leads to the business', async () => {
  window.addEventListener('tracy:pick-template', pickTemplate)
  try {
    const { api: fake } = api({
      ok: false,
      status: 409,
      code: 'BUILD_EXISTS',
      next: 'This place already has a demo with this CMS and template.'
    })
    const { host, root, opened } = await mount(fake)
    await pressBuild(host)
    const said = alerts(host)
    assert.equal(said.length, 1, JSON.stringify(said))
    assert.ok(said[0].includes(t('reason.build_exists')), said[0])
    assert.ok(!said[0].includes(t('reason.other')), said[0])
    const go = [...host.querySelectorAll('button')].find((b) => b.textContent === t('build.openPlace'))
    await lib.act(async () => go.dispatchEvent(new MouseEvent('click', { bubbles: true })))
    assert.deepEqual(opened, [{ name: 'detail', id: 'opp-new' }])
    await lib.act(async () => root.unmount())
  } finally {
    window.removeEventListener('tracy:pick-template', pickTemplate)
  }
})

test(`a code with no reason of its own shows the server's next line, and "Not available" only when there is none`, async () => {
  window.addEventListener('tracy:pick-template', pickTemplate)
  try {
    for (const [refusal, expected] of [
      [
        { ok: false, status: 409, code: 'DEMO_SELECTION_CHANGED', next: 'Choose the template again.' },
        'Choose the template again.'
      ],
      [{ ok: false, status: 500, code: 'HTTP_500' }, t('reason.other')]
    ]) {
      const { api: fake } = api(refusal)
      const { host, root } = await mount(fake)
      await pressBuild(host)
      const said = alerts(host)
      assert.equal(said.length, 1, JSON.stringify(said))
      assert.equal(said[0], t('find.buildFailed', { name: 'Ca-men', reason: expected }))
      await lib.act(async () => root.unmount())
    }
  } finally {
    window.removeEventListener('tracy:pick-template', pickTemplate)
  }
})
