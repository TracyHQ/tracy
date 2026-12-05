// The build must never fetch a font from the network (TCH 5/12/2026): one clean install of the same pack got another Space
// Grotesk file set from Google Fonts than the others and the `browser` gate failed on every case. The three families are
// committed woff2 files declared in `src/fonts.json` and served by Astro's local provider.
import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { test } from 'node:test'

import { readNameTable } from '../tools/font-notices.mjs'

const ROOT = new URL('../', import.meta.url)
// Code only: the comments explain the history and name the old provider.
const config = readFileSync(new URL('astro.config.mjs', ROOT), 'utf8').replace(/^\s*\/\/.*$/gm, '')
// Every family the build ships: the three design families and the EmDash admin's Noto Sans (`src/fonts-admin.json`).
const fonts = [
  ...JSON.parse(readFileSync(new URL('src/fonts.json', ROOT), 'utf8')),
  ...JSON.parse(readFileSync(new URL('src/fonts-admin.json', ROOT), 'utf8'))
]

test('astro.config.mjs uses only the local font provider', () => {
  assert.match(config, /fontProviders\.local\(\)/)
  assert.doesNotMatch(
    config,
    /fontProviders\.(?!local\b)\w+|fontsource|bunny|googleapis|gstatic/i,
    'a remote font provider makes the build depend on what a font server returns'
  )
})

test('every font in src/fonts.json is a local font whose files are committed', () => {
  assert.ok(fonts.length >= 4)
  assert.ok(
    fonts.some((f) => f.cssVariable === '--font-emdash'),
    'the EmDash admin family is declared locally'
  )
  for (const font of fonts) {
    assert.equal(font.provider, 'local', `${font.name}: provider`)
    assert.ok(Array.isArray(font.variants) && font.variants.length > 0, `${font.name}: variants`)
    for (const variant of font.variants)
      for (const src of variant.src) {
        assert.match(
          src,
          /^\.\/src\/fonts\/[\w-]+\.woff2$/,
          `${font.name}: ${src} must be a committed local file`
        )
        const url = new URL(src.replace(/^\.\//, ''), ROOT)
        assert.ok(existsSync(url) && statSync(url).size > 1000, `${font.name}: ${src} exists`)
      }
  }
})

test('the font licence notice names every family', () => {
  const notice = readFileSync(new URL('src/fonts/OFL.txt', ROOT), 'utf8')
  assert.match(notice, /SIL OPEN FONT LICENSE Version 1\.1/)
  for (const font of fonts) assert.ok(notice.includes(font.name), `${font.name} is in src/fonts/OFL.txt`)
})

test('src/fonts/OFL.txt carries the copyright and licence URL of every font file, read from the file itself', () => {
  const notice = readFileSync(new URL('src/fonts/OFL.txt', ROOT), 'utf8')
  for (const font of fonts)
    for (const variant of font.variants)
      for (const src of variant.src) {
        const names = readNameTable(new URL(src.replace(/^\.\//, ''), ROOT).pathname)
        assert.ok(names[0] && notice.includes(names[0]), `${src}: copyright "${names[0]}" is in OFL.txt`)
        assert.ok(names[14] && notice.includes(names[14]), `${src}: licence URL "${names[14]}" is in OFL.txt`)
      }
})

// The licensors' own notice lines (not only what the files' name tables hold: IBM's web subsets carry a shorter copyright than
// IBM's OFL.txt, which names the Reserved Font Name "Plex"). The IBM lines are the first two lines of this repository's copy for
// font version 3.201 (apps/tracy-web/src/lib/vision-test-glyphs-OFL.txt).
const LICENSOR_NOTICES = [
  'Copyright © 2017 IBM Corp. with Reserved Font Name "Plex"',
  'Copyright 2019 IBM Corp. (font version 3.201, https://github.com/IBM/plex)',
  'Copyright 2020 The Space Grotesk Project Authors (https://github.com/floriankarsten/space-grotesk)',
  'Copyright 2020 The JetBrains Mono Project Authors (https://github.com/JetBrains/JetBrainsMono)',
  'Copyright 2022 The Noto Project Authors (https://github.com/notofonts/latin-greek-cyrillic)'
]

test('src/fonts/OFL.txt keeps every licensor’s own notice line', () => {
  const notice = readFileSync(new URL('src/fonts/OFL.txt', ROOT), 'utf8')
  for (const line of LICENSOR_NOTICES)
    assert.ok(notice.includes(line), `OFL.txt lost the licensor notice: ${line}`)
})

test('the IBM notice lines are the first two lines of the repository’s own copy (skipped where the repository is absent)', (t) => {
  const copy = new URL('../../../apps/tracy-web/src/lib/vision-test-glyphs-OFL.txt', ROOT)
  if (!existsSync(copy))
    return t.skip('apps/tracy-web is not part of this package (a closed pack): nothing to compare with')
  const [first, second] = readFileSync(copy, 'utf8').split('\n')
  assert.equal(first, LICENSOR_NOTICES[0])
  assert.equal(second, LICENSOR_NOTICES[1])
})

test('emdash() does not register its own Google font: fonts is false', () => {
  // The integration adds Noto Sans through Google Fonts at build time unless `fonts: false` (node_modules/emdash, astro/index).
  const call = config.slice(config.indexOf('emdash({'))
  assert.match(call, /emdash\(\{[\s\S]*?\bfonts:\s*false\b/, 'emdash({ fonts: false })')
})

test('every font file that ships is named in OFL.txt and read from the file', () => {
  const notice = readFileSync(new URL('src/fonts/OFL.txt', ROOT), 'utf8')
  const files = readdirSync(new URL('src/fonts/', ROOT)).filter((f) => f.endsWith('.woff2'))
  const declared = new Set(
    fonts.flatMap((f) => f.variants.flatMap((v) => v.src.map((x) => x.replace('./src/fonts/', ''))))
  )
  assert.deepEqual(
    [...declared].sort(),
    files.sort(),
    'every committed font file is declared, none is left over'
  )
  for (const file of files) {
    const names = readNameTable(new URL(`src/fonts/${file}`, ROOT).pathname)
    assert.ok(
      notice.includes(names[1].replace(/ Light$/, '')),
      `${file}: family "${names[1]}" is named in OFL.txt`
    )
  }
})
