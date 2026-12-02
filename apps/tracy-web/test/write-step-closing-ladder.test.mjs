// The closing rule: a slot or frame the plan keeps visible but that holds no customer content is never handed over with its demo.
// It is used if a value exists by now, else emptied at the smallest unit that leaves no orphan, else said. Kit, copy and site are
// the invented ones of the copy check fixtures (demo-gym, Quay Fitness Studio), with a stat card added to the hero.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { copy as baseCopy, KIT, runStep } from './_write-step-run.mjs'
import { picturePackage, pictureKit, runPictures } from './_write-step-pictures.mjs'

/** The keys the picture fixtures' site holds (`_write-step-pictures.mjs`). */
const PICTURE_KEYS = [
  'module-2.pic',
  'article-7.5',
  'module-2.figure',
  'module-2.gone',
  'module-3.icon',
  'module-88.0',
  'module-88.1'
]

const text = (id, role, max, sample) => ({
  id,
  role,
  type: 'text',
  maxCharacters: max,
  sample,
  paragraphs: 1
})

/** The hero with a stat card: a number and its label in one list, one card. */
function withStatCard() {
  const kit = KIT()
  const hero = kit.doc.blocks.find((b) => b.id === 'block-2')
  hero.lists = [
    {
      id: 'block-2.stat',
      rowSlots: [
        text('block-2.7', 'stat.value', 8, '100k+'),
        text('block-2.8', 'stat.label', 30, 'Members trained')
      ]
    }
  ]
  return kit
}

const hideable = (keys) => (slot) => ({ canHide: keys.includes(slot.key) })
/** The site holds the stat card's slots, which the base kit does not list. */
const STAT_KEYS = ['module-2.7', 'module-2.8']

test('a returned stat number is emptied together with the label written beside it', async () => {
  const kit = withStatCard()
  const copy = baseCopy()
  // The writer wrote the label and returned the number: no fact gives one.
  copy.slots.push({ slot: 'block-2.8', owner: 'writer', text: 'Members coached', factIds: ['f-name'] })
  copy.returns = [{ page: 'shared', slot: 'block-2.7', reason: 'No fact states a number.' }]
  const { report, site, line } = await runStep(
    { copy },
    { extraKeys: STAT_KEYS, overSlot: hideable(STAT_KEYS) },
    { kit }
  )
  assert.equal(report.status, 'done')
  assert.equal(site.held['module-2.7'], '')
  assert.equal(site.held['module-2.8'], '', 'the label leaves with its number, no orphan label stays')
  for (const slot of ['block-2.7', 'block-2.8']) {
    assert.equal(line(slot).status, 'hidden')
    assert.equal(line(slot).closing, 'hidden')
  }
  assert.match(line('block-2.7').reason, /the writer returned this slot \(No fact states a number\.\)/)
  assert.match(line('block-2.8').reason, /goes with block-2\.7 in block-2\.stat/)
  assert.deepEqual(
    report.closing.map((c) => [c.slot, c.rung]),
    [
      ['block-2.7', 'hidden'],
      ['block-2.8', 'hidden']
    ]
  )
})

test('a slot no file fills that the site cannot empty is said to keep its demo, never written as fine', async () => {
  const kit = withStatCard()
  const { report, line } = await runStep(
    {},
    { extraKeys: STAT_KEYS, overSlot: hideable(['module-2.7']) },
    { kit }
  )
  assert.equal(report.status, 'done')
  const number = line('block-2.7')
  assert.equal(number.status, 'failed')
  assert.equal(number.closing, 'demo-remains')
  assert.match(number.reason, /the demo content remains on the site/)
})

test('a slot that has a value by the time of the write is left to it', async () => {
  const kit = withStatCard()
  const copy = baseCopy()
  copy.slots.push(
    { slot: 'block-2.7', owner: 'writer', text: '12', factIds: ['f-name'] },
    { slot: 'block-2.8', owner: 'writer', text: 'Coaches', factIds: ['f-name'] }
  )
  const { report, site, line } = await runStep(
    { copy },
    { extraKeys: STAT_KEYS, overSlot: hideable(STAT_KEYS) },
    { kit }
  )
  assert.equal(site.held['module-2.7'], '12')
  assert.equal(line('block-2.7').status, 'written')
  assert.equal(report.closing, undefined)
})

test('a frame whose drawn pictures were all rejected is emptied rather than keep the demo photo', async () => {
  const kit = pictureKit()
  kit.doc.blocks
    .find((b) => b.id === 'block-2')
    .slots.push({ id: 'block-2.lost', role: 'business.photo', type: 'image', maxCharacters: 255 })
  const pictures = picturePackage()
  pictures.problems = [
    {
      where: 'block-2.lost',
      detail: 'no picture is left for this frame after: draw rejected; redraw rejected'
    }
  ]
  const lost = ['module-2.lost']
  const { report, site, line } = await runPictures({
    files: { pictures },
    kit,
    site: { contract: { extraKeys: [...PICTURE_KEYS, ...lost], overSlot: hideable(lost) } }
  })
  assert.equal(report.status, 'done', JSON.stringify(report.cause))
  assert.ok(
    site.of('content.contract').some((c) => (c.params.empty_slots ?? []).includes('module-2.lost')),
    'the frame is emptied through the contract'
  )
  assert.equal(line('block-2.lost').status, 'hidden')
  assert.match(line('block-2.lost').reason, /the picture step left this frame without a picture/)
})

test('a frame the kit cannot hide keeps its demo picture and says so, never an empty picture tag', async () => {
  // Dev lat28 (22/11/2026): JA Boxing's exercise cards are a list row whose picture slot carries no canHide, while the
  // block's frame says the kit measured that the row loses its picture; emptied, each printed a broken <img src="/">.
  const kit = pictureKit()
  const hero = kit.doc.blocks.find((b) => b.id === 'block-2')
  hero.slots.push({ id: 'block-2.lost', role: 'business.photo', type: 'image', maxCharacters: 255 })
  hero.frames = [...(hero.frames ?? []), { id: 'block-2.lost', kind: 'photo', canHide: false }]
  const pictures = picturePackage()
  pictures.problems = [
    {
      where: 'block-2.lost',
      detail: 'no picture is left for this frame after: draw rejected; redraw rejected'
    }
  ]
  const lost = ['module-2.lost']
  const { report, site, line } = await runPictures({
    files: { pictures },
    kit,
    site: { contract: { extraKeys: [...PICTURE_KEYS, ...lost], overSlot: hideable(lost) } }
  })
  assert.equal(report.status, 'done', JSON.stringify(report.cause))
  assert.ok(
    !site.of('content.contract').some((c) => (c.params.empty_slots ?? []).includes('module-2.lost')),
    'the frame is not emptied'
  )
  assert.equal(line('block-2.lost').closing, 'demo-remains')
  assert.match(line('block-2.lost').reason, /does not let block-2\.lost be emptied/)
})

for (const capability of ['measured', 'unmeasured']) {
  test(`native ${capability} permission clears a rejected picture through the full write step`, async () => {
    const kit = pictureKit()
    kit.doc.blocks
      .find((b) => b.id === 'block-2')
      .slots.push({ id: 'block-2.lost', type: 'image', role: 'business.photo', maxCharacters: 255 })
    const pictures = picturePackage()
    pictures.problems = [{ where: 'block-2.lost', detail: 'The documentary picture was refused.' }]
    const { site, line } = await runPictures({
      files: { pictures },
      kit,
      site: {
        contract: {
          extraKeys: [...PICTURE_KEYS, 'module-2.lost'],
          overSlot: (slot) => (slot.key === 'module-2.lost' ? { canHide: capability } : {})
        }
      }
    })
    assert.equal(site.contract.held['module-2.lost'], '')
    assert.equal(line('block-2.lost').status, 'hidden')
  })
}

test('conditional native row permissions clear only a complete row with a verified peer', async () => {
  for (const sameRow of [true, false]) {
    const kit = withStatCard()
    const copy = baseCopy()
    copy.returns = [{ slot: 'block-2.7', reason: 'No supported number.' }]
    const { site, line } = await runStep(
      { copy },
      {
        extraKeys: STAT_KEYS,
        overSlot: (slot) =>
          STAT_KEYS.includes(slot.key)
            ? { canHide: 'withRow', row: sameRow ? 'module-2:stat' : slot.key }
            : {}
      },
      { kit }
    )
    assert.equal(line('block-2.7').status, sameRow ? 'hidden' : 'failed')
    assert.equal(site.held['module-2.7'], sameRow ? '' : undefined)
  }
})

test('unknown native hide tiers stay blocked', async () => {
  const kit = withStatCard()
  const { site, line } = await runStep(
    {},
    { extraKeys: STAT_KEYS, overSlot: () => ({ canHide: 'unknown-tier' }) },
    { kit }
  )
  assert.equal(line('block-2.7').status, 'failed')
  assert.equal(site.held['module-2.7'], undefined)
})

test('a conflicting hidden receipt cannot turn a retry into an unverified success', async () => {
  const kit = withStatCard()
  const copy = baseCopy()
  copy.returns = [{ slot: 'block-2.7', reason: 'No supported number.' }]
  const script = { extraKeys: STAT_KEYS, overSlot: hideable(STAT_KEYS) }
  const first = await runStep({ copy }, script, { kit })
  for (const line of first.report.slots) if (STAT_KEYS.includes(line.key)) line.readBack = 'differs'
  const again = await runStep({ copy }, script, { kit, last: first.report })
  assert.equal(again.report.status, 'stopped')
  assert.equal(again.report.cause.code, 'NEEDS_NEW_SITE')
  assert.equal(again.site.applies().length, 0)
})

test('🔒 the only words of a control that stays are never emptied alone: a button label and a form field keep their demo words', async () => {
  const { closeDemoLeft } = await import('../src/write-step/closing-ladder.js')
  const kit = {
    site: { forms: [{ block: 'part-signup', kind: 'newsletter' }] },
    blocks: [
      {
        id: 'part-signup',
        slots: [
          { id: 'signup.title', role: 'editorial.heading', type: 'text', sample: 'Join our list' },
          { id: 'signup.placeholder', role: 'editorial.button_label', type: 'text', sample: 'Email' },
          { id: 'signup.button', role: 'editorial.button_label', type: 'text', sample: 'Subscribe' }
        ],
        links: [
          { id: 'part-signup.button-1', element: 'button', labelId: 'signup.button', action: 'page-control' }
        ]
      }
    ]
  }
  const reading = {
    slots: ['signup.title', 'signup.placeholder', 'signup.button'].map((key) => ({
      key,
      type: 'text',
      current: 'demo',
      canHide: true
    }))
  }
  const unowned = ['signup.title', 'signup.placeholder', 'signup.button'].map((slot) => ({
    slot,
    type: 'text'
  }))
  const out = closeDemoLeft({ kit, reading, unowned, unaddressable: [], changes: {}, emptySlots: [] })
  // The heading goes; the button's words and the field's name stay, each line saying why.
  assert.deepEqual(out.emptySlots, ['signup.title'])
  const rung = (slot) => out.lines.find((l) => l.slot === slot)?.rung
  assert.equal(rung('signup.title'), 'hidden')
  assert.equal(rung('signup.button'), 'demo-remains')
  assert.equal(rung('signup.placeholder'), 'demo-remains')
  assert.match(
    out.lines.find((l) => l.slot === 'signup.button').reason,
    /only label of part-signup\.button-1/
  )
})
