#!/usr/bin/env node
// Reads the copyright (nameID 0), family (1), version (5), licence description (13) and licence URL (14) entries out of the
// committed woff2 files in src/fonts/, so `src/fonts/OFL.txt` says exactly what the fonts say. WOFF2 keeps the `name` table
// untransformed inside one Brotli stream; node's zlib decompresses it, nothing is installed.
//   node tools/font-notices.mjs [dir]      prints a table per file
//   node tools/font-notices.mjs --json     the same as JSON
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { brotliDecompressSync } from 'node:zlib'

const KNOWN = [
  'cmap',
  'head',
  'hhea',
  'hmtx',
  'maxp',
  'name',
  'OS/2',
  'post',
  'cvt ',
  'fpgm',
  'glyf',
  'loca',
  'prep',
  'CFF ',
  'VORG',
  'EBDT',
  'EBLC',
  'gasp',
  'hdmx',
  'kern',
  'LTSH',
  'PCLT',
  'VDMX',
  'vhea',
  'vmtx',
  'BASE',
  'GDEF',
  'GPOS',
  'GSUB',
  'EBSC',
  'JSTF',
  'MATH',
  'CBDT',
  'CBLC',
  'COLR',
  'CPAL',
  'SVG ',
  'sbix',
  'acnt',
  'avar',
  'bdat',
  'bloc',
  'bsln',
  'cvar',
  'fdsc',
  'feat',
  'fmtx',
  'fvar',
  'gvar',
  'hsty',
  'just',
  'lcar',
  'mort',
  'morx',
  'opbd',
  'prop',
  'trak',
  'Zapf',
  'Silf',
  'Glat',
  'Gloc',
  'Feat',
  'Sill'
]

function base128(buf, at) {
  let value = 0
  for (let i = 0; i < 5; i += 1) {
    const byte = buf[at.pos++]
    value = value * 128 + (byte & 0x7f)
    if (!(byte & 0x80)) return value
  }
  throw new Error('bad UIntBase128')
}

export function readNameTable(file) {
  const buf = readFileSync(file)
  if (buf.toString('latin1', 0, 4) !== 'wOF2') throw new Error(`${file}: not a woff2 file`)
  const numTables = buf.readUInt16BE(12)
  const totalCompressed = buf.readUInt32BE(20)
  const at = { pos: 48 }
  const tables = []
  for (let i = 0; i < numTables; i += 1) {
    const flags = buf[at.pos++]
    const idx = flags & 0x3f
    const tag = idx === 63 ? buf.toString('latin1', at.pos, (at.pos += 4)) : KNOWN[idx]
    const transform = flags >> 6
    const origLength = base128(buf, at)
    const transformed = tag === 'glyf' || tag === 'loca' ? transform === 0 : transform !== 0
    const length = transformed ? base128(buf, at) : origLength
    tables.push({ tag, length })
  }
  const data = brotliDecompressSync(buf.subarray(at.pos, at.pos + totalCompressed))
  let offset = 0
  for (const t of tables) {
    if (t.tag === 'name') return parseName(data.subarray(offset, offset + t.length))
    offset += t.length
  }
  throw new Error(`${file}: no name table`)
}

function parseName(t) {
  const count = t.readUInt16BE(2)
  const stringOffset = t.readUInt16BE(4)
  const names = {}
  for (let i = 0; i < count; i += 1) {
    const r = 6 + i * 12
    const platform = t.readUInt16BE(r)
    const language = t.readUInt16BE(r + 4)
    const id = t.readUInt16BE(r + 6)
    const len = t.readUInt16BE(r + 8)
    const off = stringOffset + t.readUInt16BE(r + 10)
    const raw = t.subarray(off, off + len)
    // Windows (3) and Unicode (0) strings are UTF-16BE; Macintosh (1) strings are single-byte Roman.
    const text = platform === 1 ? raw.toString('latin1') : Buffer.from(raw).swap16().toString('utf16le')
    if (platform === 3 && language === 0x409) names[id] = text
    else if (names[id] === undefined && (platform === 0 || platform === 1)) names[id] = text
  }
  return names
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const json = process.argv.includes('--json')
  const dir =
    process.argv.slice(2).find((a) => !a.startsWith('--')) ??
    new URL('../src/fonts/', import.meta.url).pathname
  const rows = readdirSync(dir)
    .filter((f) => f.endsWith('.woff2'))
    .sort()
    .map((f) => {
      const n = readNameTable(join(dir, f))
      return { file: f, family: n[1], version: n[5], copyright: n[0], license: n[13], licenseUrl: n[14] }
    })
  if (json) console.log(JSON.stringify(rows, null, 2))
  else
    for (const r of rows)
      console.log(
        `${r.file}\n  family:    ${r.family}\n  version:   ${r.version}\n  copyright: ${r.copyright}\n  license:   ${r.license}\n  url:       ${r.licenseUrl}`
      )
}
