// A link that is its label's words: a slot whose whole value is one anchor around its words (a WordPress button block, or
// HTML). Its address moves inside those words and nothing else of them changes. Invented values only.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { soleAnchor, withSoleAnchorAt } from '../src/write-step/link-doors.js'

test('one anchor around all the words is the link; its address moves and its class and words stay', () => {
  const button = '((a class="btn btn-primary" href="/about-us"))Book a table((/a))'
  assert.equal(soleAnchor(button)?.href, '/about-us')
  assert.equal(
    withSoleAnchorAt(button, '/reservation'),
    '((a class="btn btn-primary" href="/reservation"))Book a table((/a))'
  )
  assert.equal(
    withSoleAnchorAt('<a href="#" class="x">Call us</a>', 'tel:+442079460000'),
    '<a href="tel:+442079460000" class="x">Call us</a>'
  )
})

test('words around an anchor, two anchors, or no anchor are not one link', () => {
  for (const value of [
    'Read more ((a href="/a"))here((/a))',
    '((a href="/a"))one((/a)) ((a href="/b"))two((/a))',
    '((a href="/a"))one((/a)) and more',
    'Book a table',
    '',
    null
  ])
    assert.equal(soleAnchor(value), null, String(value))
})
