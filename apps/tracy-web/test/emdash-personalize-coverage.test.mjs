// `rewrite.body` names the field that holds an entry's text, whatever its name: a template whose posts keep
// their text in `body` (Tracy SaaS) is covered by the rule exactly as one that keeps it in `content`.
import assert from 'node:assert/strict'
import test from 'node:test'
import {
  coverageOf,
  isRewritten
} from '../src/lib/template-customization-question-readiness/readers/emdash-personalize-coverage.js'

const personalize = (body) => ({
  rewrite: [{ collection: 'posts', fields: ['title'], body, bodyWords: 160 }]
})

test('the field a rewrite rule names in `body` is rewritten', () => {
  for (const name of ['content', 'body']) {
    const covered = coverageOf(personalize(name))
    assert.equal(isRewritten(covered('posts', 'a', name)), true, name)
    assert.equal(isRewritten(covered('posts', 'a', 'title')), true)
  }
})

test('a body field the rule does not name stays uncovered', () => {
  const covered = coverageOf(personalize('body'))
  assert.equal(isRewritten(covered('posts', 'a', 'content')), false)
  assert.equal(isRewritten(covered('pages', 'a', 'body')), false)
})

// HIDDEN-1 asks the same of a legal page's text: a template that keeps it in `body` is judged on `body`.
import { hidden1SystemPages } from '../src/lib/template-customization-question-readiness/rules/hidden-1-system-pages.js'
import { contextOf, zipOf } from './template-customization-question-readiness-fixtures.mjs'

const release = (field, personalizeRules) =>
  contextOf(
    { platform: 'emdash', label: 'Tracy SaaS', version: '1.4.19', install: { source: { file: 'src.zip' } } },
    {
      'src.zip': zipOf({
        'tracy-saas/seed/seed.json': JSON.stringify({
          defaultLocale: 'en',
          content: {
            pages: [{ slug: 'privacy-policy', data: { title: 'Privacy', [field]: 'Helix keeps your data.' } }]
          }
        }),
        'tracy-saas/seed/personalize.json': JSON.stringify({
          replace: [{ find: 'Helix', with: '{name}' }],
          ...personalizeRules
        })
      })
    }
  )

test('HIDDEN-1: a legal page whose text sits in `body` fails with no rule and passes with a rewrite rule of that field', async () => {
  const bare = await hidden1SystemPages.run(release('body', {}))
  assert.equal(bare.status, 'fail')
  assert.match(bare.message, /pages\/privacy-policy/)
  const ruled = await hidden1SystemPages.run(
    release('body', {
      rewrite: [
        { collection: 'pages', slugs: ['privacy-policy'], fields: ['title'], body: 'body', keep: true }
      ]
    })
  )
  assert.equal(ruled.status, 'pass', ruled.message)
})

test('HIDDEN-1: a legal page whose text sits in `content` is still judged on `content`', async () => {
  const bare = await hidden1SystemPages.run(release('content', {}))
  assert.equal(bare.status, 'fail')
  const ruled = await hidden1SystemPages.run(
    release('content', {
      rewrite: [{ collection: 'pages', slugs: ['privacy-policy'], fields: [], body: 'content' }]
    })
  )
  assert.equal(ruled.status, 'pass', ruled.message)
})
