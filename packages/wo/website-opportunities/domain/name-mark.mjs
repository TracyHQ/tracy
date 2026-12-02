// The business's own mark in a name that adds a descriptive tail to it: "Ca-men - Com ca bien", "Harbour | Sport Club",
// "Pho 24 – Nguyen Hue", "Levain: Bakery and Cafe" (dev 29/11/2026, `Ca-men` in Nha Trang). Pure, no imports: the name
// rules (`own-marks.mjs`) and the site label (`builds.js`) both read it.

// A dash or a dot between spaces, a bar, or a colon followed by a space; a hyphen inside a word ("Ca-men") or a time
// ("10:30") is no separator. Matched on the name with its whitespace folded to single spaces, so each space is
// a literal one: no run of spaces for the pattern to try in more than one way.
const SEPARATOR = / [-–—·•] | ?\| ?| ?[:：] /u

/**
 * `name` split at its first separator into its mark and its tail; null for a name with no tail, or whose either part
 * holds no letter or number.
 * @param {unknown} name
 * @returns {{ mark: string, tail: string } | null}
 */
export function markSplitOf(name) {
  if (typeof name !== 'string') return null
  const text = name.replace(/\s+/g, ' ').trim()
  const at = SEPARATOR.exec(text)
  if (!at) return null
  const mark = text.slice(0, at.index).trim()
  const tail = text.slice(at.index + at[0].length).trim()
  return /[\p{L}\p{N}]/u.test(mark) && /[\p{L}\p{N}]/u.test(tail) ? { mark, tail } : null
}

/**
 * The part of `name` before its first separator, when a tail follows it (`markSplitOf`), else null.
 * @param {unknown} name
 * @returns {string | null}
 */
export const markPartOf = (name) => markSplitOf(name)?.mark ?? null
