/**
 * The demo measurements check of the template readiness verdict (ticket #436, piece `template-kit`, step
 * `demo-measures`): the site check's layout measures, run on the untouched demo at 1440 and 390
 * (`site-check/demo-measures.js`), recorded beside the contract (`demo-measures-file.js`) and read here.
 *
 *   todo demo-measure-missing     { contract, command }: not measured; `command` writes the file
 *   todo demo-measure-invalid     { contract, reason, command }
 *   todo demo-measure-stale       { contract, measured, version, command }: measured on another quickstart version
 *   todo demo-measure-incomplete  { contract, groups, reasons, command }: a group could not tell, which is never green
 *   todo demo-main-heading        more than one main heading on a demo page          ┐ a template layout fault, one code
 *   todo demo-empty-block         an empty picture frame or an empty box on the demo  │ per fault family (the first in the
 *   todo demo-overflow            text cut by its box or past the right edge          │ order above decides; `families`
 *   todo demo-orphan-row          a card row whose last line holds fewer, left a hole │ names every one found)
 *   todo demo-blank-footer-column a footer column that prints nothing                 ┘
 *                                 { contract, families, count, faults, fix }
 *   done demo-measures-clean      { contract, pages, warnings, accepted }: no block failure left (a warning, such as a
 *                                 page with no main heading, needs a person's eye and is counted, as on a built site)
 *
 * A block fault the file's `accepted` list names (same family, page and width, with a reason and who accepted it) is a
 * kept layout, not a fault: it holds nothing and is counted in `accepted`.
 *
 * The faults are the template's: nothing was written to the demo, so the fix is a template (quickstart) release. Which
 * fault is a block and which a warning is the site check's own level; this file adds no rule. A release already shown
 * on Design inspiration only warns, as the other checks. Joomla and WordPress (ticket #456; the content coverage audit
 * is Joomla only), and only when a contract seals the release (the contract piece says when none does).
 */
import { shownOnInspiration } from '../quickstart-releases.js'
import { DEMO_MEASURE_NAMES } from '../../site-check/demo-measures.js'
import { DEMO_MEASURED_PLATFORMS, demoMeasuresOfRelease } from './demo-measures-file.js'
import { DEMO_MEASURES_COMMAND, fixOf } from './fixes.js'

export { DEMO_MEASURES_COMMAND }

export const DEMO_MEASURES_STEP = 'demo-measures'

/** The fault family code of each measured group (`DEMO_MEASURE_NAMES`, whose order decides). */
const FAMILY_OF = Object.freeze({
  'main-heading': 'demo-main-heading',
  'empty-frames': 'demo-empty-block',
  'text-overflow': 'demo-overflow',
  'orphan-row': 'demo-orphan-row',
  'blank-footer-column': 'demo-blank-footer-column'
})
export const FAULT_FAMILIES = Object.freeze(
  Object.fromEntries(
    DEMO_MEASURE_NAMES.map((name) => {
      if (!FAMILY_OF[name]) throw new Error(`The demo measure ${name} has no fault family code`)
      return [name, FAMILY_OF[name]]
    })
  )
)

/** A group status that measured: green, red, or nothing of its kind to measure (the site check's own passing status). */
const MEASURED = new Set(['green', 'red', 'not-applicable'])

/** How many faults the piece names itself; the file lists them all. */
const SHOWN_FAULTS = 8

/** @param {any} release @param {any} world */
export function judgeDemoMeasures(release, world) {
  const platform = release?.setting?.platform ?? release?.platform
  if (!DEMO_MEASURED_PLATFORMS.includes(platform)) return null
  const read = world?.demoMeasures ?? demoMeasuresOfRelease(release, world?.contracts ?? new Map())
  if (read.state === 'no-contract') return null
  // What a failing answer is: a hold on a new release, only a warning on one already shown on Design inspiration.
  const failing = shownOnInspiration(release) ? 'warn' : 'todo'
  const contract = read.contract
  const command = DEMO_MEASURES_COMMAND
  if (read.state === 'none')
    return { state: failing, code: 'demo-measure-missing', params: { contract, command } }
  if (read.state === 'invalid')
    return {
      state: failing,
      code: 'demo-measure-invalid',
      params: { contract, reason: read.reason, command }
    }
  const doc = read.doc
  const version = release?.setting?.version ?? null
  if (doc.quickstart.version !== version)
    return {
      state: failing,
      code: 'demo-measure-stale',
      params: { contract, measured: doc.quickstart.version, version, command }
    }
  const groups = doc.groups.filter((g) => g.name in FAULT_FAMILIES)
  const missing = DEMO_MEASURE_NAMES.filter((name) => !groups.some((g) => g.name === name))
  const couldNotTell = groups.filter((g) => !MEASURED.has(g.status))
  if (missing.length || couldNotTell.length)
    return {
      state: failing,
      code: 'demo-measure-incomplete',
      params: {
        contract,
        groups: [...missing, ...couldNotTell.map((g) => g.name)],
        reasons: couldNotTell.map((g) => `${g.name}: ${g.reason ?? g.status}`),
        command
      }
    }
  const accepts = doc.accepted ?? []
  const isAccepted = (f) =>
    accepts.some((a) => a.family === f.family && a.page === f.page && a.width === f.width)
  const found = groups.flatMap((g) =>
    g.failures
      .filter((f) => f.level === 'block')
      .map((f) => ({
        family: FAULT_FAMILIES[g.name],
        page: f.page,
        width: f.width,
        measured: f.measured,
        reason: f.reason
      }))
  )
  const faults = found.filter((f) => !isAccepted(f))
  if (faults.length) {
    const families = Object.values(FAULT_FAMILIES).filter((code) => faults.some((f) => f.family === code))
    return {
      state: failing,
      code: families[0],
      params: {
        contract,
        families,
        count: faults.length,
        faults: faults.slice(0, SHOWN_FAULTS),
        fix: fixOf(families[0])?.text ?? null
      }
    }
  }
  const warnings = groups.reduce((n, g) => n + g.failures.filter((f) => f.level === 'warn').length, 0)
  return {
    state: 'done',
    code: 'demo-measures-clean',
    params: {
      contract,
      pages: Array.isArray(doc.pages) ? doc.pages.length : 0,
      warnings,
      accepted: found.length
    }
  }
}

/** The check, as the verdict's `CHECKS` lists one. */
export const DEMO_MEASURES_CHECK = Object.freeze({
  piece: 'template-kit',
  step: DEMO_MEASURES_STEP,
  judge: judgeDemoMeasures
})
