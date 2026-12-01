#!/usr/bin/env node
// Derive the dark-theme review badge from the shipped one (seed/media/images/joomlart/clients/vote.png).
// The badge is one raster with dark words baked in: on a dark page those words vanish. This keeps every
// coloured pixel (the Google G, the Clutch red, the stars, the blue 5.0) exactly as shipped and sets the
// neutral pixels (the words and the Clutch wordmark) to the page's light text colour, keeping each pixel's alpha.
// The white pill behind "5.0" becomes transparent and its blue words a lighter blue (the Google dark-theme blue family).
// No filter is involved. Usage: node tools/make-dark-badge.mjs [out=seed/media/images/joomlart/clients/vote-dark.png]
import sharp from 'sharp'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const src = resolve(root, 'seed/media/images/joomlart/clients/vote.png')
const out = resolve(root, process.argv[2] ?? 'seed/media/images/joomlart/clients/vote-dark.png')
const LIGHT = [232, 236, 244]
const PILL = { x0: 306, x1: 344, y0: 0, y1: 19 } // the white rounded box behind the Google rating
const RATING_BLUE = [122, 168, 250]
const NEUTRAL = 28 // max(r,g,b) - min(r,g,b) below this is a word or the wordmark, not a brand colour

const { data, info } = await sharp(src).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
const W = info.width
let words = 0
let colours = 0
for (let i = 0; i < data.length; i += 4) {
  if (data[i + 3] === 0) continue
  const px = (i / 4) % W
  const py = Math.floor(i / 4 / W)
  if (px >= PILL.x0 && px < PILL.x1 && py >= PILL.y0 && py < PILL.y1) {
    // the pixel is the blue words over white: take the blue's share as alpha
    const share = Math.min(1, Math.max(0, (255 - data[i]) / (255 - 26)))
    data[i] = RATING_BLUE[0]
    data[i + 1] = RATING_BLUE[1]
    data[i + 2] = RATING_BLUE[2]
    data[i + 3] = Math.round(share * data[i + 3])
    colours++
    continue
  }
  const chroma = Math.max(data[i], data[i + 1], data[i + 2]) - Math.min(data[i], data[i + 1], data[i + 2])
  if (chroma < NEUTRAL) {
    data[i] = LIGHT[0]
    data[i + 1] = LIGHT[1]
    data[i + 2] = LIGHT[2]
    words++
  } else colours++
}
await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } })
  .png({ compressionLevel: 9 })
  .toFile(out)
console.log(JSON.stringify({ out, width: info.width, height: info.height, words, colours }))
