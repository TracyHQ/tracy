// `fontVars.label` of a template's slot contract: the face of its small labels (eyebrows, tags, links set in its code
// face) is the worn system's code face when the system states one, else the system's body face.
import assert from 'node:assert/strict'
import { dirname, resolve } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { emdashCss } from '../src/emit.mjs'
import { loadContract, loadProfile } from '../src/library.mjs'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..')
const WITH_CODE_FACE = 'refero:5fd3b3b4-02ab-456a-87aa-e4395636b671'
const WITHOUT = 'refero:7f70ee10-123b-43cc-bd04-498cfc5b5ac0'
const saas = loadContract('emdash-tracy-saas')
const contract = { ...saas, fontVars: { ...saas.fontVars, label: ['--k-label-font'] } }

test('a system with a code face sets the labels in it', () => {
  const { vars } = emdashCss(loadProfile(ROOT, WITH_CODE_FACE), contract)
  assert.ok(vars['--font-mono'], 'the system states a code face')
  assert.equal(vars['--k-label-font'], vars['--font-mono'])
})

test('a system with no code face sets the labels in its body face', () => {
  const { vars } = emdashCss(loadProfile(ROOT, WITHOUT), contract)
  assert.equal(vars['--font-mono'], undefined)
  assert.ok(vars['--font-sans'])
  assert.equal(vars['--k-label-font'], vars['--font-sans'])
})

test('the SaaS contract names the label variable, and a contract without one writes none', () => {
  const { vars } = emdashCss(loadProfile(ROOT, WITHOUT), {
    ...saas,
    fontVars: { display: saas.fontVars.display }
  })
  assert.equal(vars['--k-label-font'], undefined)
  assert.deepEqual(saas.fontVars.label, ['--k-label-font'])
})
