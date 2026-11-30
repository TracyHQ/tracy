// The write step (ADR 0044, step 9): frozen files in, one site written, a write report out, with no model. It checks the
// files and builds the owner table before anything is written, so a bad file leaves the site untouched.
//
// Only what breaks the whole run stops it (ADR 0044, decision 26): a file that is not JSON or not the shape its step writes,
// files made on another kit or contract, a file outside its folder or not matching its hash, a site that is not ready or answers
// another contract. A dispute on a slot is settled on that slot (owner-table.js). An item with nothing to write to (a slot the
// kit or the site does not have, a picture frame with no slot, a page to create with no words, an accent that cannot be built)
// is left out with a `refused` line naming its step (`unaddressable`), and the rest is written. What the look guard
// finds on a value is written all the same and kept in `report.guard.findings`. The site check blocks on both
// (site-check/write-findings.js).
//
// It takes a site door as input and does not depend on how its site was made. The door has one method:
//   apply({ siteKey, action, params }) -> the plugin's answer
// No template and no version is written here: the contract comes from the kit, the slots from the files and the site.
//
// This slice writes the plan's hide decisions (hide-stage.js), the brand file (brand-stage.js), the picture package
// (picture-stage.js) and the site copy's mapping through `content.contract`. The later write stages of the ADR go in as
// further phases.
//
// Last, given a page reader (`pageHtml`), the printed check reads the pages back and prints a gated picture itself (printed-stage.js).
// After it, the kept pages take the plan's slugs (page-route-stage.js); a rerun first gives them their demo addresses back.
//
// Given the last report of the same site, every stage sends only what differs from it, and its lines still come out as if all
// had been written, so that a stage reading another's lines sees the whole site (last-report.js sorts them at the end).

import { menuRows } from '../lib/joomla-menu-rows.js'
import { planShapeProblems } from '../lib/plan-shape.js'
import { contentMapKey, exportContractMapping } from '../lib/site-copy/contract-mapping.js'
import { indexInputs } from '../lib/site-copy/inputs-index.js'
import { readCopy } from '../lib/site-copy-view.js'
import { kitSiteLogoBlock, prepareBrandStage } from './brand-stage.js'
import { closeDemoLeft, withClosing } from './closing-ladder.js'
import { writeContract } from './contract-write.js'
import { hideOnCreatedPages } from './created-page-hide-stage.js'
import { settleDialledPhones } from './dialled-phones.js'
import { runEmphasisStage, withEmphasis } from './emphasis-stage.js'
import { closeForms, followClosedForms } from './form-close.js'
import { hideHiddenPageLinks, relinkOrders } from './hidden-page-links-stage.js'
import { goneRowSlots } from './hide-rows.js'
import { runHideStage } from './hide-stage.js'
import { readFrozenFiles } from './input-files.js'
import { buttonClaims } from './kit-buttons.js'
import { kitSlotIds } from './kit-slot-ids.js'
import { iconLinkLines, iconsOf, linkIconChanges, routeChanges } from './kit-slot-routes.js'
import { againstLast, lastReportProblem, needsNewSite, readLastReport } from './last-report.js'
import { proveAudio } from './audio-proof.js'
import { prepareLinks } from './link-stage.js'
import { kitWithLiveHead } from './live-head-block.js'
import { lookGuard } from './look-guard.js'
import { strandMenuItems, withEveryMenuHide } from './menu-hides.js'
import { copyClaims, keptBlocks, ownerTable, planClaims, unownedSlots } from './owner-table.js'
import { holdsAddress, linkDoors } from './link-doors.js'
import { createPages, pagesWithoutCopy } from './page-create-stage.js'
import { routeLines } from './page-route-lines.js'
import { hasPlanSlugs, restoreRoutes, runRouteStage } from './page-route-stage.js'
import { coordinatesOf, runPageSettings } from './page-settings-stage.js'
import { runPhoneLinksStage, withPhoneLinks } from './phone-link-stage.js'
import { phonesOf } from './phone-links.js'
import { PICTURE_OWNER } from './picture-package.js'
import { storedRepeatTwins, titleRepeatTwins } from './title-repeats.js'
import { kitSlotKinds } from '../lib/printed-in-body.js'
import { entryPagesOf, menuItemEntryTwins, neededEntry } from './menu-item-entries.js'
import { preparePictureStage } from './picture-stage.js'
import { planLinkTable } from './plan-link-table.js'
import { runPrintedStage } from './printed-stage.js'
import { writeRecordAlts } from './record-alt-stage.js'
import { followRenamedLinks, rewriteRenamedLinks } from './renamed-link-stage.js'
import { hideSelfLinkButtons } from './self-link-buttons-stage.js'
import { notOnPlatform, onPlatform, platformStop, siteDoorFor } from './site-doors/index.js'
import { doorCall } from './settings-door.js'
import { runShareStage } from './share-stage.js'
import { correctionsReader, galleryAlts, pictureAltsOf } from './slot-corrections.js'
import { keepSpaceAround, keptPagesOf, storedDemoClaims } from './stored-demo.js'
import { climbTextFallback, withTextFallback } from './text-fallback.js'
import { unaddressableOf, withGuardFindings, withUnaddressable } from './unaddressable-lines.js'
import { hideEmptyVideoButtons } from './video-buttons-stage.js'
import { countsOf, REPORT_VERSION, slotLines } from './write-report.js'
import { withIconHoldersHidden } from './icon-holders.js'

/** What one contract call takes (the seeder's and the plugin's own limits); more is refused whole, so it is said first. */
const MAX_SLOTS = 1500
const MAX_ENTITIES = 300

const sleepFor = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const entityOf = (key) => (key.lastIndexOf('.') > 0 ? key.slice(0, key.lastIndexOf('.')) : key)

/** Where a copy problem is about the whole file rather than one entry of it (site-copy-view.js). */
const WHOLE_COPY = /^(?:file|version|fingerprint(?:\..*)?|slots|alts|seo|pages|notebook|returns)$/
const isWholeCopy = (problem) => WHOLE_COPY.test(String(problem.where))

/** Whatever keeps these files off this kit, each as a sentence. A bad entry of the copy is not here: it is one item left out. */
function fileProblems({ plan, copy, kitRef }, problems) {
  const out = planShapeProblems(plan, kitRef).map((p) => `plan: ${p}`)
  out.push(...problems.filter(isWholeCopy).map((p) => `copy: ${p.where}: ${p.detail}`))
  const made = copy?.fingerprint?.kit
  if (typeof made === 'string' && !made.split(/\s+/).includes(kitRef))
    out.push(`copy: it was made on the kit "${made}", not ${kitRef}`)
  return out
}

/**
 * Each main menu item's label line names the page the item opens (`menuPath`): a navigation link is printed with the menu's
 * words, not the page title the kit ties it to, and the site check's plan links read them so (plan-links.js). Before (dev
 * arabian-tea-em11, 30/11/2026) EmDash's header links were "printed by no page" though each led to its page.
 */
function withMenuPaths(lines, mainMenu) {
  const paths = new Map(
    (Array.isArray(mainMenu?.items) ? mainMenu.items : [])
      .filter((i) => typeof i?.slot === 'string' && typeof i.path === 'string')
      .map((i) => [i.slot, i.path])
  )
  if (!paths.size) return lines
  return lines.map((line) =>
    paths.has(line.slot) && line.menuPath === undefined ? { ...line, menuPath: paths.get(line.slot) } : line
  )
}

/** The content map keys of this mapping the site does not have: nothing to write them to. */
function missingOnSite({ reading, changes }) {
  const onSite = new Set((Array.isArray(reading.slots) ? reading.slots : []).map((s) => s?.key))
  return Object.keys(changes).filter((key) => !onSite.has(key))
}

/** The first thing about the site that keeps this mapping from being sent, or null. */
function siteProblem({ reading, contract, changes }) {
  if (reading.contract !== contract)
    return {
      code: 'CONTRACT_MISMATCH',
      reason: `The site answers the contract ${reading.contract}, the kit is ${contract}.`
    }
  const keys = Object.keys(changes)
  const entities = new Set(keys.map(entityOf)).size
  if (keys.length > MAX_SLOTS || entities > MAX_ENTITIES)
    return {
      code: 'TOO_MANY_SLOTS',
      reason: `${keys.length} slots on ${entities} entities; one contract call takes ${MAX_SLOTS} slots on ${MAX_ENTITIES} entities.`
    }
  return null
}

/**
 * @param {{ door: { apply: Function }, siteKey: string, kit: { ref: string, doc: object, platform: string },
 *   contentMap?: object | null,
 *   files: { plan: string, copy: string, brief?: string, brand?: string, pictures?: string },
 *   last?: object | null, lastRun?: string | null,
 *   accentPlace?: (slotContract: string) => Promise<object | null>, isCancelled?: () => Promise<boolean>,
 *   place?: { latitude: unknown, longitude: unknown } | null,
 *   onPhase?: (phase: string) => Promise<void>, onNoWayOut?: (named: { slot: string, reason: string }[]) => Promise<void>,
 *   pageHtml?: (input: { siteKey: string, path: string }) => Promise<string | null>, siteHosts?: string[],
 *   now?: () => number, sleep?: (ms: number) => Promise<void> }} input
 *   `last`: the report of the last run on this site, to write only what differs; `lastRun`: that run's id, for the report;
 *   `onNoWayOut`: told what the plan hides and cannot take off, before anything is written; `pageHtml`: a page of the site as a
 *   visitor reads it, for the printed check (without it the report has no `printed` section); `siteHosts`: the host names
 *   the site answers at, so a full link to a renamed address on one of them is rewritten too (renamed-link-stage.js)
 * @returns {Promise<object>} the write report; `status` is done, stopped (`cause` says why) or cancelled
 */
/** What an address slot may hold: a scheme (https:, mailto:, tel:), a path, an anchor, a query or Joomla's index.php. */
const ADDRESS = /^(?:[a-z][a-z0-9+.-]*:|\/|#|\?|index\.php)/i
/** What a picture slot may hold: a file path of the site's images. */
const IMAGE_PATH = /^\/?images\/\S+$/i

export async function runWriteStep(input) {
  const { siteKey, kit, contentMap = null, files } = input
  // Every write of the run goes through this door (look-guard.js), and what it refuses is never sent; nor is a call the
  // site's CMS has no door for (site-doors/index.js `onPlatform`).
  const guard = lookGuard({ kit: kit.doc, contentMap })
  const door = guard.door(onPlatform(input.door, kit.platform))
  const {
    isCancelled = async () => false,
    onPhase = async () => {},
    onNoWayOut = async () => {},
    now = Date.now,
    sleep = sleepFor
  } = input
  const contract = kit.doc?.contract ?? kit.ref
  const last = readLastReport(input.last)
  const started = now()
  const timings = {}
  const report = {
    version: REPORT_VERSION,
    status: 'stopped',
    cause: null,
    site: siteKey,
    kit: kit.ref,
    contract,
    inputs: {},
    timings,
    counts: countsOf([]),
    slots: [],
    disputes: [],
    unowned: [],
    unaddressable: []
  }
  // Items with nothing to write to, each `{ slot, key, owner, reason, part?, spot? }`: left out, and said as refused lines.
  const unaddressable = []
  const leaveOut = (items) => unaddressable.push(...items)
  let table = null
  let extras = {}
  let routes = { routed: new Map(), deferred: new Map() }
  let ordered = {}
  let brand = { active: false, lines: () => [] }
  // The kit as the head stages read it: its head injection block on a block the plan keeps (live-head-block.js).
  let headKit = kit.doc
  let sent = {}
  let settled = new Map()
  let strandedLabels = new Map()
  let linkIcons = []
  let pictures = { active: false, lines: () => [] }
  let hide = null
  let emptied = []
  let relinked = new Map()
  let shareLines = []
  let formLines = []
  let settingLines = []
  let links = null
  let created = { pages: new Map(), results: [], lines: [], kept: [], opened: [] }
  let restored = []
  let renamedLines = null
  let renamedLinks = null
  let phoneLinks = null
  let emphasis = new Map()
  let pictureFiles = {}
  let fallbacks = new Map()
  let copyReturns = []
  let closing = []
  // Words a file had for a slot whose hide won over them, by content map key (hide-control-labels.js).
  const heldWords = new Map()
  // The plan the page create stage reads: without the pages the copy holds no words for.
  let creating = null
  const finish = (status, cause, written = [], refused = new Map()) => {
    report.status = status
    report.cause = cause
    // What the guard found on a value was written all the same; what it held back (a channel nobody listed) was not sent.
    report.guard = { findings: guard.findings(), refused: guard.refused(), allowed: guard.allowed() }
    report.unaddressable = unaddressableOf(unaddressable)
    let lines = []
    if (table) {
      const hidden = hide?.results({ emptied, refused, settled, relinked, written })
      lines = slotLines({
        owners: table.owners,
        // A slot of a row the plan gave up has its own line, as it left with its row.
        unowned: report.unowned.filter((u) => !hidden?.rowKeys?.has(contentMapKey(u.slot))),
        extras,
        written,
        refused,
        ordered,
        brandLines: brand.lines({ written, refused }),
        settled,
        pictureLines: pictures.lines({ written, refused }),
        hides: hidden?.hides,
        frameLines: hidden?.lines,
        shareLines: [
          ...created.lines,
          ...settingLines,
          ...shareLines,
          ...pageRouteLines(),
          ...(renamedLinks?.lines ?? []),
          ...iconLinkLines(linkIcons, { written, refused, ordered })
        ],
        links: links?.results({
          written,
          refused,
          settled,
          hides: hidden?.hides ?? new Map(),
          removed: hidden?.removed ?? new Map()
        }),
        ...routes
      })
    }
    // A value the renamed-link stage rewrote is read back as the site holds it now (renamed-link-stage.js).
    lines = followRenamedLinks(lines, renamedLinks)
    lines = withGuardFindings(withUnaddressable(lines, report.unaddressable), report.guard.findings)
    lines = withPhoneLinks(withTextFallback(withEmphasis(lines, emphasis), fallbacks), phoneLinks)
    lines = withClosing(lines, closing, emptied)
    lines = withMenuPaths(lines, extras?.mainMenu)
    const followedForms = followClosedForms(lines, kit.doc, formLines)
    const discharged = new Set(followedForms.filter((line, i) => line !== lines[i]).map((line) => line.slot))
    lines = followedForms
    // A stage the site's CMS has no door for says so on its line, which is then skipped, never a refusal of the site
    // (site-doors/index.js `notOnPlatform`; the three CMS plan, decision 3).
    lines = lines.map((line) => notOnPlatform(line, kit.platform))
    if (report.noWayOut) report.noWayOut = report.noWayOut.filter((item) => !discharged.has(item.slot))
    if (closing.length) report.closing = closing
    if (emphasis.size)
      report.emphasis = [...emphasis].map(([key, e]) => ({
        key,
        storage: e.storage,
        converted: Boolean(e.stored),
        ...(e.warning ? { warning: e.warning } : {}),
        ...(e.blocking ? { blocking: true } : {})
      }))
    const against = last.active ? againstLast(lines, last, status) : { slots: lines }
    report.slots = against.slots
    // Rows kept against the plan, per list (hide-lines.js): what the site check's list-rows holds the printed list to.
    if (table && hide) {
      const rows = hide.results({ emptied, refused, settled, relinked, written }).rows
      if (rows.length) report.rows = rows
    }
    report.counts = countsOf(report.slots)
    if (last.active) report.rewrite = { from: input.lastRun ?? null, left: against.left }
    timings.total = now() - started
    return report
  }
  const stopped = (cause) => finish('stopped', cause)
  // The site's CMS chooses the door its contract is read and written through (site-doors/index.js). A kit whose platform has
  // no door that writes stops here, before any file is read or any call is sent.
  const unwritable = platformStop(kit)
  if (unwritable) return stopped(unwritable)
  const siteDoor = siteDoorFor(kit.platform)
  // A page the run gave its demo address back and did not rename again is said to be at the demo address, never carried as renamed.
  const pageRouteLines = () =>
    renamedLines ??
    routeLines(
      restored.map(({ article: _article, ...route }) => ({
        ...route,
        to: route.from,
        outcome: 'refused',
        reason:
          'the run gave this page its demo address back for the rewrite and ended before it took its slug again'
      }))
    )
  const timed = async (stage, job) => {
    await onPhase(stage)
    const from = now()
    try {
      return await job()
    } finally {
      timings[stage] = now() - from
    }
  }

  const checked = await timed('check', async () => {
    const wrongReport = lastReportProblem(last, { siteKey, contract })
    if (wrongReport) return { stop: wrongReport }
    const read = await readFrozenFiles(files)
    report.inputs = read.inputs
    if (read.stop) return { stop: read.stop }
    const { copy, brief } = read.values
    // Icons drawn inside a slot that holds only them leave with that slot, whatever the plan said of each (icon-holders.js).
    const iconHolders = withIconHoldersHidden(read.values.plan, { kit: kit.doc, contentMap })
    const plan = iconHolders.plan
    if (iconHolders.moved.length) report.iconHolders = iconHolders.moved
    const head = kitWithLiveHead(kit.doc, plan)
    headKit = head.kit
    if (head.moved) report.headBlock = head.moved
    brand = await prepareBrandStage({
      brand: read.values.brand,
      brandPath: files.brand,
      inputs: read.inputs.brand,
      kit: headKit,
      accentPlace: input.accentPlace,
      last,
      templateSheets: input.templateSheets && (() => input.templateSheets({ door, siteKey })),
      siteLogoBlock: input.siteLogoBlock ?? kitSiteLogoBlock(kit)
    })
    if (brand.stop) return { stop: brand.stop }
    leaveOut(brand.unaddressable ?? [])
    const corrections = correctionsReader(door, siteKey, contract)
    pictures = await preparePictureStage({
      corrections,
      templateFile: input.templateFiles && ((file) => input.templateFiles({ siteKey, file })),
      pictures: read.values.pictures,
      picturesPath: files.pictures,
      inputs: read.inputs.pictures,
      kit: kit.doc,
      contract,
      brand: read.values.brand,
      brandPath: files.brand,
      contentMap,
      last
    })
    if (pictures.stop) return { stop: pictures.stop }
    leaveOut(pictures.unaddressable ?? [])
    guard.refuse(pictures.refused ?? [])
    const copyRead = readCopy(copy)
    copyReturns = Array.isArray(copy?.returns) ? copy.returns : []
    const problems = fileProblems({ plan, copy, kitRef: kit.ref }, copyRead.problems)
    if (problems.length)
      return { stop: { code: 'BAD_FILE', reason: `The files cannot be written: ${problems.join('; ')}` } }
    // A copy entry that is not what the copy step writes is left out of the copy's view; it is said once, on step 6.
    leaveOut(
      copyRead.problems
        .filter((p) => !isWholeCopy(p))
        .map((p) => ({ slot: String(p.where), owner: null, step: 6, reason: `copy: ${p.detail}` }))
    )
    const exported = exportContractMapping({
      copy,
      contract,
      revision: 'set from the site',
      kit: kit.doc,
      brief,
      plan,
      contentMap,
      // A WordPress contract takes plain text keyed by slot (contract-mapping-wordpress.js); the others take the markup.
      platform: kit.platform
    })
    const provenanceProblems = exported.problems.filter((p) => p.code === 'ARTICLE_PROVENANCE')
    const refusedCopy = new Set(provenanceProblems.map((p) => p.where))
    // Words in an address slot (a kit role ending in `_url`, or a content map slot of type url) are a link to a page that does
    // not exist, and words in a picture slot (type image) are no picture: they are not written, and the slot keeps what it
    // holds or what its own owner (the plan's link, step 8's picture) writes. Before (dev lat29, 23/11/2026) the writer put a
    // caption in each of JA Diner's About gallery link fields, and eight pictures linked to "/Guests dining on Emirati
    // dishes" and the like, each a 404; at lat30 JA Boxing's writer wrote words into a button's address and a picture slot,
    // three slot disputes. The report keeps them in `copyNotWritten`, a note on step 6, not a fault of the site.
    const roles = kitSlotKinds(kit.doc)
    const mapSlots = new Map(
      (Array.isArray(contentMap?.slots) ? contentMap.slots : []).map((s) => [s?.key, s])
    )
    const typeOf = new Map([...mapSlots].map(([key, s]) => [key, s?.type]))
    // The address slots the plan's own links lead from (ADR 0044, decision 3: the plan owns link targets), read on the content
    // map the site's inspect answers with: an address the copy also gives is the link's. Before (dev arabian-tea-lat41,
    // 27/11/2026) the writer filled JA Diner's slide button addresses as row fields, and the plan's links to them were refused
    // "written by another file, which keeps it".
    const planAddresses = new Map()
    {
      // The content map's slots, else the kit's own (its blocks' and list rows' slots, by content map key).
      const kitSlots = (Array.isArray(kit.doc?.blocks) ? kit.doc.blocks : []).flatMap((b) => [
        ...(Array.isArray(b?.slots) ? b.slots : []),
        ...(Array.isArray(b?.lists) ? b.lists : []).flatMap((l) =>
          Array.isArray(l?.rowSlots) ? l.rowSlots : []
        )
      ])
      const slots = mapSlots.size
        ? [...mapSlots.values()]
        : kitSlots.filter((k) => typeof k?.id === 'string').map((k) => ({ ...k, key: contentMapKey(k.id) }))
      const bySlot = new Map(slots.map((x) => [x.key, x]))
      const doorOf = linkDoors({ kit: kit.doc, reading: { slots }, rows: [], contentMap })
      for (const d of keptBlocks(plan))
        for (const l of Array.isArray(d?.links) ? d.links : []) {
          if (typeof l?.link !== 'string') continue
          const door = doorOf(l.link)
          if (door.via === 'slot' || door.via === 'shared')
            for (const key of door.keys ?? [])
              if (holdsAddress(bySlot.get(key))) planAddresses.set(key, l.link)
        }
    }
    const wordsOf = (s) => (Array.isArray(s.items) ? s.items.join(' ') : String(s.text ?? '')).trim()
    const notWords = copyRead.view.slots
      .map((s) => {
        const words = wordsOf(s)
        if (!words) return null
        const type = typeOf.get(contentMapKey(s.slot))
        // The site never fills a field the template keeps empty (QuickstartContract checkValue, SLOT_EMPTY_STATE): its
        // occupancy shapes the layout. Dev lat29/lat30: JA Boxing's writer filled three such fields, three refusals.
        const mapped = mapSlots.get(contentMapKey(s.slot))
        if (
          typeof mapped?.sample === 'string' &&
          mapped.sample.trim() === '' &&
          !mapped.siteIdentity &&
          type !== 'image'
        )
          return { slot: s.slot, why: 'the template keeps this field empty, and the site never fills it' }
        if (type === 'image' && !IMAGE_PATH.test(words))
          return { slot: s.slot, why: 'words in a picture slot are no picture' }
        if (planAddresses.has(contentMapKey(s.slot)))
          return {
            slot: s.slot,
            why: `the plan's link ${planAddresses.get(contentMapKey(s.slot))} decides this address, so the link writes it`
          }
        if (
          (String(roles.get(s.slot)?.role ?? '').endsWith('_url') || type === 'url') &&
          !ADDRESS.test(words)
        )
          return {
            slot: s.slot,
            why: 'words in an address slot are no address: a visitor would follow them to a page that does not exist'
          }
        return null
      })
      .filter(Boolean)
    for (const s of notWords) {
      refusedCopy.add(s.slot)
      delete exported.mapping.changes[contentMapKey(s.slot)]
    }
    if (notWords.length) report.copyNotWritten = notWords
    leaveOut(
      provenanceProblems.map((p) => ({
        slot: String(p.where),
        key: contentMapKey(String(p.where)),
        owner: 'writer',
        step: 6,
        reason: `copy: ${p.detail}`
      }))
    )
    extras = exported.extras
    // An article body that is no faithful excerpt of its planned owner post is never written as the writer gave it. When the
    // plan names that post, its opening within the slot's limit is written instead (faithful by construction); otherwise the
    // body is left out and said on step 6. Before (dev lat31b, 23/11/2026) one such body stopped the whole write, and the
    // site stayed the template.
    const inventedPosts = exported.problems.filter((p) => p.code === 'ARTICLE_EXCERPT')
    const repairedPosts = []
    for (const p of inventedPosts) {
      const key = contentMapKey(String(p.where))
      if (typeof p.excerpt === 'string' && p.excerpt) {
        exported.mapping.changes[key] = p.excerpt
        repairedPosts.push({ slot: String(p.where), post: p.postId ?? null })
      } else delete exported.mapping.changes[key]
    }
    if (repairedPosts.length) report.postExcerpts = repairedPosts
    leaveOut(
      inventedPosts
        .filter((p) => !(typeof p.excerpt === 'string' && p.excerpt))
        .map((p) => ({
          slot: String(p.where),
          key: contentMapKey(String(p.where)),
          owner: 'writer',
          step: 6,
          reason: `copy: ${p.detail}`
        }))
    )
    // A page the plan creates with no words in the copy is not created, and said once on step 6; every other page is written.
    const wordless = new Set(pagesWithoutCopy(plan, extras.pages))
    leaveOut(
      [...wordless].map((page) => ({
        slot: page,
        key: null,
        owner: 'writer',
        step: 6,
        reason: 'copy: the plan creates this page and the copy holds no words for it, so it was not created'
      }))
    )
    creating = wordless.size
      ? {
          ...plan,
          site: {
            ...plan.site,
            legalPages: plan.site.legalPages.filter(
              (page) => !wordless.has(page?.id ?? `legal:${page?.kind}`)
            )
          }
        }
      : plan
    const index = indexInputs({
      plan,
      kit: kit.doc,
      brief,
      contentMap: contentMap ?? undefined,
      compileHiddenLists: true
    })
    // A copy slot the kit does not have has nothing to write to: it is left out and said as refused, and the rest is written.
    const known = kitSlotIds(kit.doc)
    for (const slot of index.kitSlots.keys()) known.add(slot)
    const copyView = copyRead.view
    const strays = copyView.slots.filter((s) => !known.has(s.slot))
    for (const stray of strays) delete exported.mapping.changes[contentMapKey(stray.slot)]
    leaveOut(
      strays.map((s) => ({
        slot: s.slot,
        key: contentMapKey(s.slot),
        owner: s.owner,
        step: 6,
        reason: `copy: the kit has no slot ${s.slot}`
      }))
    )
    const view = {
      ...copyView,
      slots: copyView.slots.filter((s) => known.has(s.slot) && !refusedCopy.has(s.slot))
    }
    const fromPlan = planClaims(
      {
        plan,
        kit: kit.doc,
        hidden: index.hidden,
        hiddenLists: index.hiddenLists,
        menuHide: extras.mainMenu?.hide,
        filled: index.expected,
        rowsGone: goneRowSlots({ plan, kit: kit.doc, filled: index.expected })
      },
      read.inputs.plan.file
    )
    // An alt goes through the door only where the plugin says it opens its slot; any other keeps its skipped line.
    const placed = galleryAlts({
      alts: extras.alts ?? {},
      // Step 8's alts, written from the pictures it placed, go over the writer's (ADR 0043 section 3f).
      pictureAlts: pictureAltsOf(read.values.pictures),
      picturesFile: read.inputs.pictures?.file ?? null,
      contentMap,
      hidden: new Set([...pictures.claims, ...fromPlan].filter((c) => c.kind === 'hide').map((c) => c.slot)),
      file: read.inputs.copy.file
    })
    const fromStepEight = pictureAltsOf(read.values.pictures)
    const alts =
      placed.claims.length && !(await corrections()).alts
        ? {
            claims: [],
            changes: {},
            left: { ...extras.alts, ...fromStepEight },
            leftByPicture: Object.keys(fromStepEight)
          }
        : placed
    // The frames whose alt is step 8's: their lines are the picture's, and record-alt-stage.js may still write them.
    const altOwners = Object.fromEntries(alts.leftByPicture.map((frame) => [frame, PICTURE_OWNER]))
    extras = { ...extras, alts: alts.left, altOwners }
    pictureFiles = read.values.pictures?.mapping?.changes ?? {}
    // The slot prints only as its kept picture's alt, so a plan's hide of it hides nothing: the alt stands.
    const altSlots = new Set(alts.claims.map((claim) => claim.slot))
    const fromCopy = copyClaims(view.slots, read.inputs.copy.file)
    const filing = [
      ...brand.claims,
      ...pictures.claims,
      ...fromCopy,
      ...alts.claims,
      ...fromPlan.filter((claim) => !altSlots.has(claim.slot))
    ]
    const buttons = buttonClaims({ plan, kit: kit.doc, contentMap, claims: filing, file: kit.ref })
    for (const [slot, source] of buttons.twins)
      exported.mapping.changes[contentMapKey(slot)] = exported.mapping.changes[contentMapKey(source)]
    // A kept page's own masthead entry takes what was written for its list (menu-item-entries.js): words through the copy's
    // changes, a picture through the picture stage's, whose upload the twin shares.
    const entries = menuItemEntryTwins({
      plan,
      kit: kit.doc,
      contentMap,
      claims: [...filing, ...buttons.claims]
    })
    for (const [slot, source] of entries.twins) {
      const from = contentMapKey(source)
      const values =
        pictures.changes && from in pictures.changes ? pictures.changes : exported.mapping.changes
      values[contentMapKey(slot)] = values[from]
    }
    // An entry frame the picture step left empty is no frame left without a picture when a twin fills it, or when no kept
    // page prints it (dev lat29, 23/11/2026: JA Diner's masthead entries of the login and registration pages, and those
    // of About and Contact that took the Bookings photo, were four blocking faults).
    const kept = unaddressable.filter((item) =>
      neededEntry(item, {
        twins: entries.twins,
        entryPages: entryPagesOf({ kit: kit.doc, contentMap }),
        kept: keptPagesOf(plan, kit.doc).map((p) => p.id)
      })
    )
    unaddressable.splice(0, unaddressable.length, ...kept)
    // A heading that repeats its page's demo title takes the page's new title (title-repeats.js).
    const repeats = titleRepeatTwins({
      plan,
      kit: kit.doc,
      contentMap,
      claims: [...filing, ...buttons.claims, ...entries.claims]
    })
    for (const [slot, source] of repeats.twins)
      exported.mapping.changes[contentMapKey(slot)] = exported.mapping.changes[contentMapKey(source)]
    const stored = storedRepeatTwins({
      kit: kit.doc,
      contentMap,
      claims: [...filing, ...buttons.claims, ...entries.claims, ...repeats.claims]
    })
    for (const [slot, source] of stored.twins)
      exported.mapping.changes[contentMapKey(slot)] = exported.mapping.changes[contentMapKey(source)]
    const speaking = [...filing, ...buttons.claims, ...entries.claims, ...repeats.claims, ...stored.claims]
    const keptClaims = new Set(speaking.filter((claim) => claim.kind !== 'hide').map((claim) => claim.slot))
    for (const claim of fromPlan) {
      if (!claim.hiddenList) continue
      const conflict = claim.hiddenList.children.find((slot) => keptClaims.has(slot))
      if (conflict) claim.hiddenList = { ...claim.hiddenList, conflict }
    }
    table = ownerTable(
      [
        ...speaking,
        ...storedDemoClaims({
          plan,
          kit: kit.doc,
          contentMap,
          filled: new Set(speaking.map((claim) => claim.slot)),
          file: kit.ref
        })
      ],
      { kit: kit.doc }
    )
    // A dispute is settled on its slot (owner-table.js): a claim that lost is not written, and the rest of the run goes on.
    const valuesOf = new Map([
      ...brand.claims.map((claim) => [claim, brand.changes]),
      ...pictures.claims.map((claim) => [claim, pictures.changes]),
      ...fromCopy.map((claim) => [claim, exported.mapping.changes]),
      ...alts.claims.map((claim) => [claim, alts.changes])
    ])
    for (const loser of table.losers) {
      const values = valuesOf.get(loser)
      // Words that lost to a hide stay at hand: a control's only label is written with them rather than hidden alone.
      if (values && loser.kind === 'text' && table.owners.get(loser.slot)?.kind === 'hide')
        heldWords.set(contentMapKey(loser.slot), values[contentMapKey(loser.slot)])
      // Two claims of one file share its value under one key: the winner's value stays.
      if (values && values !== valuesOf.get(table.owners.get(loser.slot)))
        delete values[contentMapKey(loser.slot)]
    }
    extras = withEveryMenuHide({ extras, owners: table.owners, contentMap })
    guard.know({ owners: table.owners, routes: brand.routes ?? null, copy, brief })
    report.keptPages = keptPagesOf(plan, kit.doc)
    // The pages each per-menu-item entry prints on, for the checks that read which page shows which slot.
    const entryPages = entryPagesOf({ kit: kit.doc, contentMap })
    if (Object.keys(entryPages).length) report.entryPages = entryPages
    report.disputes = table.disputes
    report.unowned = unownedSlots({ plan, kit: kit.doc, owners: table.owners })
    const { changes, ...found } = routeChanges(exported.mapping.changes, kit.doc, view.slots)
    routes = found
    const spaced = keepSpaceAround(changes, contentMap)
    ordered = { ...spaced, ...alts.changes }
    sent = exported.mapping.changes
    const allChanges = { ...spaced, ...alts.changes, ...brand.changes, ...pictures.changes }
    const refusal = needsNewSite(last, {
      plan,
      kit: kit.doc,
      owners: table.owners,
      extras,
      changes: allChanges
    })
    if (refusal) return { stop: refusal }
    return {
      plan,
      brief,
      copySlots: view.slots,
      mapping: {
        ...exported.mapping,
        changes: allChanges,
        evidence: { ...exported.mapping.evidence, ...brand.evidence, ...pictures.evidence }
      }
    }
  })
  if (checked.stop) return stopped(checked.stop)
  const { mapping, plan, brief } = checked
  // What the site check holds the printed pages to: the plan's kept links and end actions, the brief's phones, where the business is.
  const planned = planLinkTable({ plan, kit: kit.doc, brief })
  if (planned.planLinks.length) report.planLinks = planned.planLinks
  if (planned.endActions.length) report.endActions = planned.endActions
  if (planned.phones.length) report.phones = planned.phones
  const coordinates = coordinatesOf(input.place ?? null, brief)
  if (coordinates) report.place = coordinates
  if (await isCancelled()) return finish('cancelled', null)

  const apply = (call) => door.apply(call)
  const inspected = await timed('inspect', async () => {
    try {
      const reading = await apply({ siteKey, action: 'content.contract', params: { operation: 'inspect' } })
      if (!reading?.ok) return { stop: { code: 'INSPECT_REFUSED', reason: await siteDoor.refusal(reading) } }
      // A slot the site does not have has nothing to write to: it is left out, and its owner's step is named.
      const missing =
        reading.contract === contract ? missingOnSite({ reading, changes: mapping.changes }) : []
      for (const key of missing) {
        delete mapping.changes[key]
        delete mapping.evidence?.[key]
      }
      const ownerOf = (key) => table.owners.get(key.replace(/^module-/, 'block-'))?.owner ?? null
      leaveOut(
        missing.map((key) => ({
          slot: key.replace(/^module-/, 'block-'),
          key,
          owner: ownerOf(key),
          reason: `the site does not have the slot ${key}`
        }))
      )
      const problem = siteProblem({ reading, contract, changes: mapping.changes })
      if (problem) return { stop: problem }
      return { reading }
    } catch (error) {
      return { stop: { code: 'INSPECT_REFUSED', reason: String(error?.message ?? error) } }
    }
  })
  if (inspected.stop) return stopped(inspected.stop)
  if (await isCancelled()) return finish('cancelled', null)

  // Before the first write: what the run already knows it will send, judged once; a finding does not hold the write back.
  guard.check({
    action: 'content.contract',
    params: { operation: 'apply', changes: mapping.changes }
  })
  for (const call of brand.planned ?? []) guard.check(call)

  // A rerun on pages the last run renamed: they answer at their demo addresses again, which every stage before the route stage reads.
  const restoring = await restoreRoutes({ door, siteKey, routes: input.last?.routes })
  restored = restoring.restored
  if (restoring.stop) return stopped(restoring.stop)

  // First of all the writes: a link to a created page needs its address (page-create-stage.js).
  created = await createPages({
    door,
    siteKey,
    kit: kit.doc,
    plan: creating,
    owners: table.owners,
    extras,
    last,
    phones: phonesOf(brief)
  })
  settled = new Map(created.results)
  report.keptPages.push(...created.kept)
  // A rerun's restored addresses and the created pages move the revision the contract call must name, which the inspect above read
  // before them: read it again, or the call is refused "Content changed" with nothing written (card AL, 2026-11-06).
  if (restored.length || created.results.length) {
    const again = await apply({
      siteKey,
      action: 'content.contract',
      params: { operation: 'inspect' }
    }).catch((error) => ({ ok: false, message: String(error?.message ?? error) }))
    if (!again?.ok)
      return stopped({
        code: 'INSPECT_REFUSED',
        reason: `the site could not be read again after the pages moved: ${again?.message ?? again?.error ?? 'no answer'}`
      })
    inspected.reading = again
  }

  // Before the hide stage: a slot a kept link writes is not emptied as well.
  if (
    [...table.owners.values()].some((claim) => claim.kind === 'link') ||
    kit.doc.blocks?.some((b) => b.links?.some((l) => l.action === 'media-source'))
  ) {
    links = await timed('links', () =>
      prepareLinks({
        contentMap,
        door,
        siteKey,
        kit: kit.doc,
        plan,
        brief,
        owners: table.owners,
        reading: inspected.reading,
        extras,
        taken: mapping.changes,
        last,
        createdPages: created.pages,
        pageAt: siteDoor.pageAt ? siteDoor.pageAt(inspected.reading) : null
      })
    )
    if (links.audioFailures?.length) {
      report.audio = links.audioFailures
      return stopped({
        code: 'AUDIO_SOURCE_REFUSED',
        reason: links.audioFailures.map((f) => `${f.slot}: ${f.reason}`).join('; ')
      })
    }
    Object.assign(mapping.changes, links.changes)
    Object.assign(mapping.evidence, links.evidence)
    // A slot a plan link writes has an owner, though the plan names the link and not the slot.
    report.unowned = report.unowned.filter((u) => !(contentMapKey(u.slot) in links.changes))
    // A relabelled menu item whose target cannot move leaves the menus with its label (link-stage.js `stranded`).
    const leavingItems = strandMenuItems({
      stranded: links.stranded,
      extras,
      changes: mapping.changes,
      contentMap
    })
    extras = leavingItems.extras
    strandedLabels = leavingItems.labels
    // A row's icon follows the network its link now opens, in the template's own icon set (kit-slot-routes.js).
    const rowIcons = linkIconChanges({ kit: kit.doc, links: links.changes })
    for (const [key, value] of Object.entries(rowIcons.changes)) {
      mapping.changes[key] = value
      ordered[key] = value
    }
    linkIcons = rowIcons.owned.map((slot) => ({ slot, key: contentMapKey(iconsOf(kit.doc).get(slot).field) }))
    report.unowned = report.unowned.filter((u) => !rowIcons.owned.includes(u.slot))
  }

  // Page frame first: the blocks and pages the plan drops; the hidden slots go with the contract call.
  const hiding = await timed('hide', () =>
    runHideStage({
      door,
      siteKey,
      kit: kit.doc,
      plan,
      owners: table.owners,
      extras,
      reading: inspected.reading,
      changes: mapping.changes,
      contract,
      sleep,
      last,
      heldWords,
      linked: links?.overHides ?? new Set(),
      doorOf: links?.doorOf ?? null,
      menuOwnsPage: siteDoor.menuOwnsPage ?? !siteDoor.menuInContract,
      ...(siteDoor.dropPages ? { dropPages: (args) => siteDoor.dropPages({ ...args, contentMap }) } : {}),
      onNoWayOut: async (named) => {
        report.noWayOut = named
        await onNoWayOut(named)
      }
    })
  )
  if (hiding.stop) return stopped(hiding.stop)
  hide = hiding
  mapping.emptySlots = [...new Set([...hide.emptySlots, ...(links?.emptySlots ?? [])])]
  // Where the menus are slots of the contract (EmDash, site-doors/emdash.js `menuInContract`), a main menu item the plan does
  // not keep leaves with its label slot in the one contract call, instead of being unpublished as a Joomla menu item.
  const menuGone = siteDoor.menuInContract
    ? (hide.settingsExtras?.mainMenu?.hide ?? []).filter((h) =>
        (inspected.reading.slots ?? []).some((s) => s?.key === h.slot)
      )
    : []
  if (siteDoor.menuInContract && hide.settingsExtras?.mainMenu) {
    for (const h of menuGone) delete mapping.changes[h.slot]
    mapping.emptySlots = [...new Set([...mapping.emptySlots, ...menuGone.map((h) => h.slot)])]
    hide.settingsExtras = { ...hide.settingsExtras, mainMenu: { ...hide.settingsExtras.mainMenu, hide: [] } }
  }
  for (const [key, value] of Object.entries(hide.restored ?? {})) {
    mapping.changes[key] = value
    ordered[key] = value
  }
  // The closing rule: a kept slot or frame that holds no customer content is not handed over with its demo (closing-ladder.js).
  const closed = closeDemoLeft({
    kit: kit.doc,
    reading: hide.reading,
    unowned: report.unowned,
    unaddressable,
    undrawn: pictures.undrawn ?? [],
    returns: copyReturns,
    // A rerun: what an earlier run wrote is customer content the site still holds.
    held: last.active
      ? last
          .held()
          .filter((line) => line.status === 'written')
          .map((line) => line.slot)
      : [],
    changes: mapping.changes,
    // A slot the hide stage removes with its row is not kept, so it is no demo left.
    emptySlots: [
      ...mapping.emptySlots,
      ...(hide.takenSlots ?? []),
      ...last
        .held()
        .filter((line) => line.status === 'hidden' && typeof line.key === 'string')
        .map((line) => line.key)
    ]
  })
  closing = closed.lines
  for (const key of closed.dropped) {
    delete mapping.changes[key]
    delete mapping.evidence?.[key]
  }
  mapping.emptySlots = [...mapping.emptySlots, ...closed.emptySlots]
  // A link slot to a hidden page that its kept row keeps (SLOT_NOT_HIDEABLE) is written with a living page instead (card AM).
  if (Array.isArray(kit.doc?.site?.hiddenPageLinks) && mapping.emptySlots.length) {
    try {
      const rows = await menuRows(doorCall(door, siteKey))
      mapping.relink = relinkOrders({
        reading: hide.reading,
        emptySlots: mapping.emptySlots,
        kit: kit.doc,
        plan,
        rows
      })
    } catch {
      // No menu to read: the slots are emptied or refused as before, and the plain text rule at the end still holds them.
    }
  }
  if (await isCancelled()) return finish('cancelled', null)

  let reading = hide.reading
  if (brand.active) {
    const branded = await timed('brand', () => brand.write({ apply, siteKey, sleep, reading }))
    if (branded.stop) return stopped(branded.stop)
    reading = branded.reading
    for (const key of branded.dropped) delete mapping.changes[key]
    if (await isCancelled()) return finish('cancelled', null)
  }

  if (pictures.active) {
    const placed = await timed('pictures', () => pictures.write({ apply, siteKey, sleep, reading }))
    if (placed.stop) return stopped(placed.stop)
    reading = placed.reading
    for (const key of placed.dropped) delete mapping.changes[key]
    if (await isCancelled()) return finish('cancelled', null)
  }

  // What the site already holds stays out of the one call, and its lines read as written.
  const held = Object.keys(mapping.changes).filter((key) => last.sameKey(key, mapping.changes[key]))
  for (const key of held) {
    delete mapping.changes[key]
    delete mapping.evidence?.[key]
  }
  const wrote = await timed('write', () =>
    writeContract({
      applyContract: siteDoor.applyContract,
      apply,
      siteKey,
      reading,
      mapping,
      isCancelled,
      sleep
    })
  )
  report.rounds = wrote.rounds
  emptied = wrote.emptied ?? []
  relinked = wrote.relinked ?? new Map()
  if (wrote.cancelled) return finish('cancelled', null, [], wrote.refused)
  if (wrote.stop) return finish('stopped', wrote.stop, [], wrote.refused)
  if (links?.readbackAudio) {
    report.audio = await links.readbackAudio()
    if (report.audio.some((a) => !a.stored)) {
      return finish(
        'stopped',
        {
          code: 'AUDIO_SOURCE_READBACK_FAILED',
          reason: report.audio.map((a) => `${a.key}: ${a.reason}`).join('; ')
        },
        [...wrote.written, ...held],
        wrote.refused
      )
    }
  }
  // A refused text slot keeps no demo words if it can help it: plain words, else hidden, else said (text-fallback.js).
  fallbacks = await climbTextFallback({
    refused: wrote.refused,
    changes: mapping.changes,
    evidence: mapping.evidence,
    kit: kit.doc,
    contentMap,
    before: reading,
    inspect: () => apply({ siteKey, action: 'content.contract', params: { operation: 'inspect' } }),
    send: (order) =>
      writeContract({
        applyContract: siteDoor.applyContract,
        apply,
        siteKey,
        reading: order.reading,
        mapping: {
          contract: mapping.contract,
          changes: order.changes,
          evidence: order.evidence,
          emptySlots: order.emptySlots
        },
        isCancelled,
        sleep
      })
  })
  const written = [...wrote.written, ...held]
  // Step 8's alts no contract slot carries go into the records that keep them beside their picture (record-alt-stage.js).
  const recordAlts = await writeRecordAlts({
    door,
    siteKey,
    contentMap,
    alts: Object.fromEntries(Object.keys(extras.altOwners ?? {}).map((f) => [f, extras.alts[f]])),
    pictures: pictureFiles,
    written
  })
  // A heading whose demo value is HTML takes its emphasis as real tags, after the contract call wrote its words (emphasis-stage.js).
  emphasis = await runEmphasisStage({ door, siteKey, contentMap, written: wrote.written, ordered })
  // On WordPress the main menu is its navigation post, which the site door writes itself (site-doors/wordpress-menu.js):
  // the writer's labels and the items the plan takes off. The page settings stage, which writes Joomla menu items, gets
  // none of its hides.
  let menuWritten = []
  if (siteDoor.writeMenu && hide.settingsExtras?.mainMenu) {
    const wrote = await siteDoor.writeMenu({
      apply: door.apply,
      siteKey,
      applyId: `menu-${Date.now().toString(36)}`,
      mainMenu: hide.settingsExtras.mainMenu
    })
    menuWritten = [...wrote]
    hide.settingsExtras = { ...hide.settingsExtras, mainMenu: { ...hide.settingsExtras.mainMenu, hide: [] } }
  }
  // Last: the page settings, which the contract door does not take (page-settings-stage.js).
  const settings = await timed('settings', () =>
    runPageSettings({
      door,
      siteKey,
      kit: kit.doc,
      sent,
      extras: hide.settingsExtras,
      place: input.place ?? null,
      brief,
      isCancelled,
      last
    })
  )
  settingLines = settings.lines ?? []
  settled = new Map([
    ...recordAlts,
    ...settings.results,
    ...hide.held,
    ...created.results,
    ...strandedLabels,
    ...menuWritten,
    ...menuGone.map((h) => [
      h.item,
      emptied.includes(h.slot)
        ? { status: 'written', ordered: '', reason: `${h.why}: the item was taken off the menu` }
        : { status: 'failed', reason: `${h.why}, but the item could not be taken off the menu` }
    ])
  ])
  if (settings.cancelled) return finish('cancelled', null, written, wrote.refused)
  // Then the share pictures, from what the picture and brand stages say they wrote (share-stage.js).
  // It has no phase of its own: it makes a few calls, and the phase list is what callers already know.
  const shared = await runShareStage({
    door,
    siteKey,
    kit: kit.doc,
    pageIds: (plan.pages ?? []).filter((p) => p?.decision === 'keep').map((p) => p.id),
    menutype: hide.settingsExtras?.mainMenu?.menutype ?? null,
    pictureLines: pictures.lines({ written, refused: wrote.refused }),
    brandLines: brand.lines({ written, refused: wrote.refused }),
    isCancelled,
    last
  })
  formLines = await closeForms({ door, siteKey, plan, kit: kit.doc, last })
  shareLines = [
    ...shared.lines,
    ...formLines,
    // After the contract call, which saves the head block's module in its own form: the kit's empty video button rule.
    ...(await hideEmptyVideoButtons({ door, siteKey, kit: headKit })),
    // And the kit's blocks a created page must not show, on those pages only (card AT).
    ...(await hideOnCreatedPages({ door, siteKey, kit: headKit, created: created.opened }))
  ]
  if (shared.cancelled) return finish('cancelled', null, written, wrote.refused)
  if (links) await timed('link-menus', () => links.writeMenu())
  // After other content writes: inserting a verified phone wrapper changes the Claude Cowork plugin's slot paths and revision.
  const phoneStarted = now()
  phoneLinks = await runPhoneLinksStage({
    door,
    siteKey,
    contract,
    brief,
    written,
    ordered,
    admitted: inspected.reading,
    isCancelled
  })
  timings.phoneLinks = now() - phoneStarted
  report.phoneLinks = {
    ...phoneLinks,
    results: [...phoneLinks.results].map(([key, result]) => ({ key, ...result }))
  }
  if (phoneLinks.cancelled) return finish('cancelled', null, written, wrote.refused)
  const done = finish('done', null, written, wrote.refused)
  if (input.pageHtml && done.status === 'done')
    report.printed = await timed('printed', () =>
      runPrintedStage({
        door,
        siteKey,
        kit: kit.doc,
        lines: done.slots,
        keptPages: done.keptPages ?? [],
        entryPages: report.entryPages ?? null,
        pageHtml: (path) => input.pageHtml({ siteKey, path })
      })
    )
  // A phone link refused for want of a door is read against the page: the template may already dial the brief's number (card AZ).
  if (
    input.pageHtml &&
    done.status === 'done' &&
    report.slots.some((s) => s.status === 'refused' && s.keeps)
  ) {
    report.slots = await settleDialledPhones({
      lines: report.slots,
      planLinks: report.planLinks,
      keptPages: report.keptPages ?? [],
      pageHtml: (path) => input.pageHtml({ siteKey, path })
    })
    report.counts = countsOf(report.slots)
  }
  // Last of the writes, once every page was found and read back at its demo address: the kept pages take the plan's slugs.
  if (report.status === 'done' && hasPlanSlugs(plan)) {
    const routed = await timed('routes', async () => {
      const out = await runRouteStage({
        door,
        siteKey,
        kit: kit.doc,
        plan,
        copySlots: checked.copySlots,
        keptPages: report.keptPages ?? [],
        menutype: hide.settingsExtras?.mainMenu?.menutype ?? null
      })
      // Then every link written as a string to an address the stage moved follows it (card AD).
      renamedLinks = await rewriteRenamedLinks({
        door,
        siteKey,
        routes: out.routes,
        hosts: input.siteHosts ?? [],
        writeSlots: async ({ reading, changes, evidence }) =>
          writeContract({
            applyContract: siteDoor.applyContract,
            apply,
            siteKey,
            reading,
            mapping: { contract: mapping.contract, changes, evidence },
            isCancelled,
            sleep
          })
      })
      return out
    })
    renamedLines = routed.lines
    report.keptPages = routed.keptPages
    if (routed.routes.length) report.routes = routed.routes
  }
  // After the renames: the kit's "more" buttons that lead to their own page, each kept page named at the address it answers now.
  if (report.status === 'done')
    shareLines = [
      ...shareLines,
      ...(await hideSelfLinkButtons({
        door,
        siteKey,
        kit: headKit,
        keptPages: report.keptPages ?? [],
        menutype: hide.settingsExtras?.mainMenu?.menutype ?? null
      })),
      // And the links in the kit's containers that still lead to a page the plan hid read as plain text (card AM).
      ...(await hideHiddenPageLinks({ door, siteKey, kit: headKit, plan, keptPages: report.keptPages ?? [] }))
    ]
  if (report.audio?.length) {
    if (await isCancelled()) return finish('cancelled', null, written, wrote.refused)
    // Reinspect after every settings/route write; a storage drift never reaches the browser.
    report.audio = await links.readbackAudio()
    if (report.audio.every((a) => a.stored))
      report.audio = await timed('audio-proof', () =>
        proveAudio({
          orders: report.audio,
          kit: kit.doc,
          plan,
          keptPages: report.keptPages ?? [],
          host: input.host,
          isCancelled
        })
      )
    links.acceptAudioProof(report.audio)
    if (await isCancelled()) return finish('cancelled', null, written, wrote.refused)
    if (report.audio.some((a) => a.status !== 'verified'))
      return finish(
        'stopped',
        {
          code: report.audio.some((a) => !a.stored)
            ? 'AUDIO_SOURCE_READBACK_FAILED'
            : typeof input.host === 'function'
              ? 'AUDIO_PLAYER_READBACK_FAILED'
              : 'AUDIO_PROOF_REQUIRED',
          reason: report.audio.map((a) => `${a.key}: ${a.reason}`).join('; ')
        },
        written,
        wrote.refused
      )
  }
  return finish('done', null, written, wrote.refused)
}
