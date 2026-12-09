/**
 * The three steps of one place (mock r6-a): which steps are done, the current step with its one line, and the ONE
 * action, from the card's research, brief job, latest brief and demo state. The Details stepper and the list card
 * both read this model, so a card never offers Build demo before a brief exists.
 *
 *   node --test --test-concurrency=1 packages/site/tracy-website-opportunities/test/client-stepper.test.mjs
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'

import { reviewChipOf, stepLineText, stepperView } from '../src/client/stepper-model.ts'

const RESEARCHED = { state: 'done', researchedAt: '2026-11-09T11:22:00Z', done: true }
const BRIEF = { id: 'b-3', n: 3, createdAt: '2026-11-09T12:00:00Z' }
const states = (view) => view.steps.map((s) => s.state).join(' ')

test('not started: Research is current with Start research', () => {
  const view = stepperView({
    research: { state: 'not_started', researchedAt: null, done: false },
    researchJob: null,
    demo: 'none'
  })
  assert.equal(states(view), 'current future future')
  assert.equal(view.lineKey, 'stepper.research.notStarted')
  assert.deepEqual(view.action, { kind: 'start-research', labelKey: 'job.start' })
  assert.equal(view.running, false)
})

test('researching: Research runs, no button but Running', () => {
  const view = stepperView({
    research: { state: 'running', researchedAt: null, done: false },
    researchJob: { state: 'running' },
    demo: 'none'
  })
  assert.equal(view.current, 'research')
  assert.equal(view.running, true)
  assert.equal(view.action, null)
  assert.equal(view.lineKey, 'stepper.research.running')
})

test('a failed research says why and offers Try again', () => {
  const view = stepperView({
    research: { state: 'failed', researchedAt: null, done: false },
    researchJob: { state: 'failed' },
    demo: 'none'
  })
  assert.equal(view.steps[0].failed, true)
  assert.equal(view.errorKey, 'stepper.research.failed')
  assert.equal(view.action?.labelKey, 'action.tryAgain')
})

test('researched: step 1 done with its date, Make content brief', () => {
  const view = stepperView({ research: RESEARCHED, brief: null, demo: 'none' })
  assert.equal(states(view), 'done current future')
  assert.equal(view.steps[0].doneAt, RESEARCHED.researchedAt)
  assert.equal(view.lineKey, 'stepper.brief.ready')
  assert.deepEqual(view.action, { kind: 'make-brief', labelKey: 'brief.make' })
})

test('brief running: step 2 current, Running', () => {
  const view = stepperView({
    research: RESEARCHED,
    briefJob: { state: 'running', step: 'labelling' },
    brief: null,
    demo: 'none'
  })
  assert.equal(view.current, 'brief')
  assert.equal(view.running, true)
  assert.equal(view.action, null)
  assert.equal(view.lineKey, 'stepper.brief.running')
})

test('brief failed: the failed step is named in plain words, Try again', () => {
  const view = stepperView({
    research: RESEARCHED,
    briefJob: { state: 'failed', step: 'labelling', error: { code: 'VISION_TIMEOUT' } },
    brief: null,
    demo: 'none'
  })
  assert.equal(view.current, 'brief')
  assert.equal(view.steps[1].failed, true)
  assert.equal(view.errorKey, 'brief.job.error.at.labelling')
  assert.doesNotMatch(view.errorKey, /VISION/)
  assert.deepEqual(view.action, { kind: 'retry-brief', labelKey: 'action.tryAgain' })
})

test('brief ready: steps 1 and 2 done, Build demo', () => {
  const view = stepperView({
    research: RESEARCHED,
    briefJob: { state: 'done' },
    brief: BRIEF,
    demo: 'none'
  })
  assert.equal(states(view), 'done done current')
  assert.equal(view.steps[1].doneAt, BRIEF.createdAt)
  assert.deepEqual(view.action, { kind: 'build', labelKey: 'v3.buildDemo' })
})

test('demo building: step 3 runs', () => {
  for (const demo of ['queued', 'building']) {
    const view = stepperView({ research: RESEARCHED, brief: BRIEF, demo })
    assert.equal(view.current, 'build')
    assert.equal(view.running, true)
    assert.equal(view.action, null)
  }
})

test('a failed or expired demo keeps step 3 current with its own press', () => {
  const failed = stepperView({ research: RESEARCHED, brief: BRIEF, demo: 'failed' })
  assert.equal(failed.action?.kind, 'retry-build')
  assert.equal(failed.steps[2].failed, true)
  const expired = stepperView({ research: RESEARCHED, brief: BRIEF, demo: 'expired' })
  assert.equal(expired.action?.kind, 'rebuild')
})

test('a demo whose agent stopped on a question says so; any other failure says the build stopped', () => {
  // `Ca-men` on dev (29/11/2026): the card read only "The demo build stopped before it was finished".
  const view = (demoError) => stepperView({ research: RESEARCHED, brief: BRIEF, demo: 'failed', demoError })
  assert.equal(view('AGENT_DEMO_ENDED_ASKING').errorKey, 'demo.reason.asked')
  assert.equal(view('AGENT_DEMO_ENDED_ASKING').action?.kind, 'retry-build')
  for (const code of ['AGENT_DEMO_ENDED_UNCHECKED', null, undefined])
    assert.equal(view(code).errorKey, 'stepper.build.failed', String(code))
})

test('a site built but needing review keeps step 3 current as a review, never Failed, with Try again', () => {
  const view = stepperView({ research: RESEARCHED, brief: BRIEF, demo: 'review' })
  assert.equal(view.current, 'build')
  assert.equal(view.errorKey, null)
  assert.equal(view.review, true)
  assert.equal(view.lineKey, 'stepper.build.needsReview')
  assert.deepEqual(view.action, { kind: 'retry-build', labelKey: 'action.tryAgain' })
  assert.equal(view.steps[2].failed, false)
  assert.deepEqual(view.steps[2].status, { key: 'stepper.needsReview', tone: 'warn' })
  assert.deepEqual(reviewChipOf(view), { key: 'chip.siteReview', tone: 'warn' })
  // A build that really stopped still reads Failed.
  assert.deepEqual(reviewChipOf(stepperView({ research: RESEARCHED, brief: BRIEF, demo: 'failed' })), {
    key: 'stepper.failed',
    tone: 'error'
  })
})

test('demo ready: every step done, no action, Send demo is not a step', () => {
  const view = stepperView({
    research: RESEARCHED,
    brief: BRIEF,
    demo: 'ready',
    demoAt: '2026-11-09T13:00:00Z'
  })
  assert.equal(view.steps.length, 3)
  assert.deepEqual(
    view.steps.map((s) => s.id),
    ['research', 'brief', 'build']
  )
  assert.equal(states(view), 'done done done')
  assert.equal(view.current, null)
  assert.equal(view.action, null)
  assert.equal(view.steps[2].doneAt, '2026-11-09T13:00:00Z')
})

test('a stale brief still counts as a brief: Build demo, never Make content brief again', () => {
  const view = stepperView({
    research: RESEARCHED,
    brief: { ...BRIEF, current: false },
    demo: 'none'
  })
  assert.equal(view.action?.kind, 'build')
})

// Dev 02/12/2026, tracy-diner on EmDash: the chain stopped at the page plan and the write did not land, and step 3 read
// only "its last check found problems" with nothing to review. It now says where the build stopped, and STEP_NINE_CHECK_FAILED
// (a write that may have landed, then failed its final check) says the check did not pass, never that text was kept.
test('a step chain build that stopped says at which step, and that the final check of the write did not pass', () => {
  const stopped = { step: 'plan', code: 'CHAIN_BENCH_CHECK_FAILED', writeCode: 'STEP_NINE_CHECK_FAILED' }
  const view = stepperView({ research: RESEARCHED, brief: BRIEF, demo: 'review', demoStopped: stopped })
  assert.equal(view.current, 'build')
  assert.equal(view.review, true)
  assert.equal(view.errorKey, null)
  assert.equal(view.lineKey, 'stepper.build.stopped.plan')
  assert.deepEqual(view.lineMore, {
    keys: ['stepper.build.stopped.checkFailed', 'stepper.build.stopped.next'],
    code: 'CHAIN_BENCH_CHECK_FAILED'
  })
  assert.deepEqual(view.action, { kind: 'retry-build', labelKey: 'action.tryAgain' })
  assert.equal(
    stepLineText(view, (key) => `[${key}]`),
    '[stepper.build.stopped.plan] [stepper.build.stopped.checkFailed] [stepper.build.stopped.next]'
  )
  // A write that ended done adds no sentence about text; the write itself carries its own code.
  const plain = stepperView({
    research: RESEARCHED,
    brief: BRIEF,
    demo: 'review',
    demoStopped: { step: 'copy' }
  })
  assert.deepEqual(plain.lineMore, { keys: ['stepper.build.stopped.next'], code: null })
  const write = stepperView({
    research: RESEARCHED,
    brief: BRIEF,
    demo: 'review',
    demoStopped: { step: 'write', code: 'STEP_NINE_CHECK_FAILED', writeCode: 'STEP_NINE_CHECK_FAILED' }
  })
  assert.equal(write.lineKey, 'stepper.build.stopped.write')
  assert.equal(write.lineMore?.code, 'STEP_NINE_CHECK_FAILED')
})

test('a build without a chain stop reads exactly as before', () => {
  for (const demoStopped of [undefined, null, {}, { step: 'rm -rf' }, { step: 'plan', code: 'a sentence' }]) {
    const view = stepperView({ research: RESEARCHED, brief: BRIEF, demo: 'review', demoStopped })
    if (demoStopped?.step === 'plan') {
      // A known step with an odd code still names the step, never the odd code.
      assert.equal(view.lineMore?.code, null)
      continue
    }
    assert.equal(view.lineKey, 'stepper.build.needsReview', JSON.stringify(demoStopped))
    assert.equal(view.lineMore, null)
  }
  // A passing build and a failed agent-demo action are untouched by a stop the server would never send with them.
  const ready = { step: 'plan', code: null, writeCode: null }
  assert.equal(
    stepperView({ research: RESEARCHED, brief: BRIEF, demo: 'ready', demoStopped: ready }).lineMore,
    null
  )
  const failed = stepperView({ research: RESEARCHED, brief: BRIEF, demo: 'failed', demoStopped: ready })
  assert.equal(failed.errorKey, 'stepper.build.failed')
  assert.equal(failed.lineMore, null)
})

test('only a write stopped before writing says template text was not replaced; any other write code names the check', () => {
  const more = (writeCode) =>
    stepperView({
      research: RESEARCHED,
      brief: BRIEF,
      demo: 'review',
      demoStopped: { step: 'plan', code: 'CHAIN_BENCH_CHECK_FAILED', writeCode }
    }).lineMore?.keys[0]
  for (const code of ['CONTRACT_MISMATCH', 'TOO_MANY_SLOTS', 'BAD_FILE', 'MISSING_FILE', 'INSPECT_REFUSED'])
    assert.equal(more(code), 'stepper.build.stopped.textNotReplaced', code)
  // The baseline could not be proven: the final check never ran, so it is not said to have failed.
  assert.equal(more('STEP_NINE_BASELINE_UNPROVEN'), 'stepper.build.stopped.checkNotRun')
  for (const code of ['STEP_NINE_CHECK_FAILED', 'SOMETHING_NEW'])
    assert.equal(more(code), 'stepper.build.stopped.checkFailed', code)
})
